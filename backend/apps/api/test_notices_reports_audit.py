"""
Tests for the notification center, staff reports, the audit trail, and closing applications.
"""
import datetime
import importlib
import os
from unittest import mock

import pytest
from django.urls import reverse
from django.utils import timezone

from apps.academics.models import Gender
from apps.applications.models import ApplicationStatus, ApplicationStatusHistory, HostelApplication
from apps.audit.models import AuditLog
from apps.hostels.models import BedStatus, WardenAssignment
from apps.notifications.models import Notification
from apps.roommates.models import RequestStatus, RoommateGroup, RoommateGroupMember, RoommateRequest

from .test_security_and_validation import get, make_pass, pass_payload, post, world  # noqa: F401

pytestmark = pytest.mark.django_db
STAY = {'start_date': '2026-08-01', 'end_date': '2027-05-31'}


def titles(user):
    return list(Notification.objects.filter(recipient=getattr(user, 'user', user)).values_list('title', flat=True))


def application_of(student):
    return HostelApplication.objects.get(student=student)


def group_of(world, *students, room=None):
    group = RoommateGroup.objects.create(cycle=world.cycle, target_room=room or world.room1)
    for student in students:
        RoommateGroupMember.objects.create(group=group, student=student)
    return group


class TestNotificationCenter:
    def test_each_person_sees_and_reads_only_their_own(self, client, world):
        owner, other = world.student(), world.student()
        mine = [Notification.objects.create(recipient=owner.user, title=f'N{i}', message='m') for i in range(3)]

        body = get(client, owner, 'notifications').json()
        assert body['unread_count'] == 3 and [n['title'] for n in body['notifications']] == ['N2', 'N1', 'N0']
        assert get(client, other, 'notifications').json()['notifications'] == []
        assert post(client, other, 'notification_read', pk=mine[0].pk).status_code == 404

        assert post(client, owner, 'notification_read', pk=mine[0].pk).json() == {'unread_count': 2}
        assert post(client, owner, 'notification_read', pk=mine[0].pk).status_code == 200
        assert post(client, owner, 'notifications_read_all').json() == {'unread_count': 0}

    def test_signed_out_is_refused(self, client):
        assert client.get(reverse('api:notifications')).status_code == 401
        assert client.post(reverse('api:notifications_read_all')).status_code == 401

    def test_roommate_request_and_answer(self, client, world):
        sender, receiver = world.applied(world.room1), world.applied(world.room1)
        sent = post(client, sender, 'roommates_send_request', {'target_student_id': receiver.student_id})
        assert f'Roommate request from {sender.registry.full_name} ({sender.student_id})' in titles(receiver)
        post(client, receiver, 'roommates_respond_request', {'action': 'ACCEPT'}, pk=sent.json()['request_id'])
        assert 'Roommate request accepted' in titles(sender)

    def test_leaving_a_group_tells_the_others(self, client, world):
        leaver, stays = world.applied(world.room1), world.applied(world.room1)
        group_of(world, leaver, stays)
        assert post(client, leaver, 'roommates_leave_group').status_code == 200
        assert 'Your roommate group changed' in titles(stays) and titles(leaver) == []

    def test_gate_pass_and_ticket_reach_both_sides(self, client, world):
        resident = world.student(world.room1)
        payload = pass_payload(pass_type='OUTSTATION_PASS')
        pass_id = post(client, resident, 'gatepass_list', payload).json()['gate_pass']['id']
        assert any('Gate pass request' in t for t in titles(world.warden1)) and titles(world.warden2) == []
        post(client, world.warden1, 'gatepass_action', {'action': 'warden_approve'}, pk=pass_id)
        assert 'Gate pass approved' in titles(resident)

        ticket = post(client, resident, 'rms_tickets', {'title': 'Tap', 'description': 'Leaks'}).json()['ticket']
        for _ in range(2):  # the same status twice is one notice
            post(client, world.warden1, 'rms_ticket_update', {'status': 'RESOLVED'}, pk=ticket['id'])
        assert titles(resident).count(f"Room repair {ticket['ticket_number']}") == 1

    def test_a_mail_failure_does_not_undo_the_action(self, client, world):
        sender, receiver = world.applied(world.room1), world.applied(world.room1)
        with mock.patch('apps.notifications.services.dispatcher.send_mail', side_effect=OSError('down')):
            response = post(client, sender, 'roommates_send_request', {'target_student_id': receiver.student_id})
        assert response.status_code == 200 and len(titles(receiver)) == 1


class TestAllotmentRecords:
    def test_allotment_is_told_recorded_and_audited(self, client, world):
        student = world.applied(world.room1)
        application = application_of(student)
        assert post(client, world.admin, 'allotment_assign', STAY, pk=application.pk).status_code == 200
        assert any(t.startswith('Bed allotted') for t in titles(student))
        assert ApplicationStatusHistory.objects.filter(application=application, to_status='ALLOCATED').count() == 1
        entry = AuditLog.objects.get(action='BED_ALLOTTED')
        assert entry.actor == world.admin and entry.changes_json['student_id'] == student.student_id
        assert entry.ip_address == '127.0.0.1'

    def test_waiting_list_is_announced_once(self, client, world):
        student = world.applied(world.room1)
        world.room1.beds.update(status=BedStatus.OCCUPIED)
        for _ in range(2):
            assert post(client, world.admin, 'allotment_assign', STAY, pk=application_of(student).pk).status_code == 200
        assert titles(student).count('You are on the waiting list') == 1
        assert ApplicationStatusHistory.objects.filter(to_status='WAITLISTED').count() == 1


class TestClosingApplications:
    def test_reject_needs_authority_and_a_reason(self, client, world):
        student = world.applied(world.room1)
        pk = application_of(student).pk
        assert post(client, student, 'allotment_reject', {'reason': 'x'}, pk=pk).status_code == 403
        assert post(client, world.warden1, 'allotment_reject', {'reason': 'x'}, pk=pk).status_code == 403
        assert post(client, world.admin, 'allotment_reject', {'reason': '  '}, pk=pk).status_code == 400
        assert post(client, world.admin, 'allotment_reject', {'reason': 'Fee hold'}, pk=pk).status_code == 200

        application = application_of(student)
        assert (application.status, application.review_notes, application.reviewed_by) == (
            ApplicationStatus.REJECTED, 'Fee hold', world.admin)
        assert 'Application rejected' in titles(student)
        assert post(client, world.admin, 'allotment_reject', {'reason': 'again'}, pk=pk).status_code == 404

    def test_delegated_warden_rejects_only_when_every_choice_is_theirs(self, client, world):
        WardenAssignment.objects.filter(user=world.warden1).update(can_approve_allocation=True)
        mine, shared = world.applied(world.room1), world.applied(world.room1)
        application_of(shared).choices.create(hostel=world.h2, priority=2)
        assert post(client, world.warden1, 'allotment_reject', {'reason': 'x'}, pk=application_of(shared).pk).status_code == 403
        assert post(client, world.warden1, 'allotment_reject', {'reason': 'x'}, pk=application_of(mine).pk).status_code == 200

    def test_withdraw_releases_the_roommates_and_allows_a_new_application(self, client, world):
        student, mate, asker = (world.applied(world.room1) for _ in range(3))
        group_of(world, student, mate)
        RoommateRequest.objects.create(sender=asker, receiver=student, cycle=world.cycle)
        pk = application_of(student).pk

        assert post(client, mate, 'application_withdraw', pk=pk).status_code == 404
        assert get(client, student, 'applications').json()['applications'][0]['can_withdraw'] is True
        assert post(client, student, 'application_withdraw', pk=pk).status_code == 200
        assert not RoommateGroup.objects.exists()
        assert RoommateRequest.objects.get().status == RequestStatus.CANCELLED
        assert 'Your roommate group changed' in titles(mate)
        assert post(client, student, 'application_withdraw', pk=pk).status_code == 400
        choices = {'choices': [{'priority': 1, 'hostel_id': world.h2.pk}]}
        assert post(client, student, 'applications', choices).status_code == 201

    def test_a_student_with_a_bed_cannot_withdraw(self, client, world):
        resident = world.student(world.room1)
        assert post(client, resident, 'application_withdraw', pk=application_of(resident).pk).status_code == 400


class TestDayPass:
    def test_day_pass_ends_the_same_day(self, client, world):
        resident = world.student(world.room1)
        noon = timezone.localtime().replace(hour=12, minute=0) + datetime.timedelta(days=1)

        def ask(pass_type, back):
            return post(client, resident, 'gatepass_list', pass_payload(
                pass_type=pass_type, departure_date=noon.isoformat(), expected_return_date=back.isoformat())).status_code

        assert ask('DAY_PASS', noon + datetime.timedelta(hours=8)) == 201
        assert ask('DAY_PASS', noon + datetime.timedelta(days=1)) == 400
        assert ask('OUTSTATION_PASS', noon + datetime.timedelta(days=1)) == 201


class TestReports:
    def test_figures_are_scoped_to_the_warden(self, client, world):
        resident = world.student(world.room1)
        world.student(world.room2)
        make_pass(resident)
        application = application_of(resident)
        application.choices.create(hostel=world.h1, priority=1)
        application.choices.create(hostel=world.h1, room=world.room1, priority=2)

        mine = get(client, world.warden1, 'report_summary').json()
        assert [h['hostel_code'] for h in mine['hostels']] == ['T1']
        assert (mine['occupancy']['total_beds'], mine['occupancy']['occupied_beds']) == (3, 1)
        # Two choices in the same hostel are still one application.
        assert {a['status']: a['count'] for a in mine['applications']}['ALLOCATED'] == 1
        assert mine['branches'] == [{'name': 'Computer Science', 'count': 1}]
        assert get(client, world.admin, 'report_summary').json()['occupancy']['occupied_beds'] == 2

    def test_csv_is_scoped_safe_and_audited(self, client, world):
        resident = world.student(world.room1)
        resident.registry.full_name = '=HYPERLINK("x")'
        resident.registry.save()
        world.student(world.room2)
        text = get(client, world.warden1, 'report_occupancy_csv').content.decode('utf-8-sig')
        assert 'Hostel T1' in text and 'Hostel T2' not in text
        assert "'=HYPERLINK" in text
        assert AuditLog.objects.filter(action='OCCUPANCY_EXPORTED', actor=world.warden1).count() == 1
        assert get(client, world.warden1, 'report_occupancy_csv', {'hostel_id': world.h2.pk}).status_code == 404

    @pytest.mark.parametrize('name', ['report_summary', 'report_occupancy_csv', 'audit_log'])
    def test_students_and_visitors_are_refused(self, client, world, name):
        assert get(client, world.student(gender=Gender.FEMALE), name).status_code == 403
        client.logout()
        assert client.get(reverse(f'api:{name}')).status_code == 401

    def test_audit_trail_is_for_administrators(self, client, world):
        gate_pass = make_pass(world.student(world.room1))
        post(client, world.warden1, 'gatepass_action', {'action': 'warden_reject', 'remarks': 'Exam'}, pk=gate_pass.pk)
        assert get(client, world.warden1, 'audit_log').status_code == 403
        entry = get(client, world.admin, 'audit_log').json()['entries'][0]
        assert (entry['action'], entry['actor']) == ('GATE_PASS_WARDEN_REJECT', world.warden1.email)


def test_production_mail_settings_are_accepted_by_django(settings):
    """Django refuses connection details outside OPTIONS, which used to stop every email."""
    env = {
        'DJANGO_SECRET_KEY': 'k' * 60, 'DJANGO_ALLOWED_HOSTS': 'example.com',
        'DATABASE_URL': 'postgresql://u:p@localhost/db', 'EMAIL_HOST_PASSWORD': 'secret', 'EMAIL_HOST': 'smtp.example.com',
        'EMAIL_BACKEND': '',
    }
    from django.core import mail
    with mock.patch.dict(os.environ, env):
        base = importlib.import_module('config.settings.base')
        importlib.reload(base)
        production = importlib.reload(importlib.import_module('config.settings.production'))
        settings.MAILERS = production.MAILERS
        assert mail.mailers['default'].host == 'smtp.example.com'
        os.environ['EMAIL_HOST_PASSWORD'] = ''
        assert 'dummy' in importlib.reload(production).MAILERS['default']['BACKEND']
