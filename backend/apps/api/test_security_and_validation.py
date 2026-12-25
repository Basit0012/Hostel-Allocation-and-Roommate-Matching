"""
Regression tests for API permissions and input validation.

Covers: staff-only actions, warden hostel scope, gate pass state rules, maintenance
ticket ownership, the application window, malformed JSON, and roommate group joins.
"""
import datetime
import itertools

import pytest
from django.contrib.auth import get_user_model
from django.urls import reverse
from django.utils import timezone

from apps.academics.models import (
    AdmissionBatch, Branch, DegreeProgram, Department, Gender, StudentRegistry, University,
)
from apps.accounts.models import Role
from apps.allocations.models import Allocation
from apps.applications.models import AccommodationCycle, ApplicationStatus, GatePass, HostelApplication
from apps.hostels.models import (
    Bed, BedStatus, Block, Floor, GenderPolicy, Hostel, HostelStatus, RMSTicket, Room, WardenAssignment,
)
from apps.roommates.models import RoommateGroup, RoommateGroupMember, RoommateRequest
from apps.students.models import StudentProfile

User = get_user_model()
pytestmark = pytest.mark.django_db


class World:
    """Two boys' hostels, one girls' hostel, a warden for each boys' hostel, and student helpers."""

    def __init__(self):
        self.university = University.objects.create(name='Test University', code='TU')
        department = Department.objects.create(university=self.university, name='CSE', code='CSE')
        program = DegreeProgram.objects.create(department=department, name='B.Tech', duration_years=4)
        self.branch = Branch.objects.create(program=program, name='Computer Science', code='CS')
        self.batch = AdmissionBatch.objects.create(program=program, year=2025)
        now = timezone.now()
        self.cycle = AccommodationCycle.objects.create(
            academic_year='2026-2027', semester=1, name='Fall', is_active=True,
            application_start=now - datetime.timedelta(days=1), application_end=now + datetime.timedelta(days=10),
        )
        self.admin = User.objects.create_user(email='admin.t@lpu.in', password='x', role=Role.ADMIN)
        self.h1, self.room1 = self.hostel('T1', GenderPolicy.MALE)
        self.h2, self.room2 = self.hostel('T2', GenderPolicy.MALE)
        self.girls, self.girls_room = self.hostel('T3', GenderPolicy.FEMALE)
        self.warden1 = self.warden('w1@lpu.in', self.h1)
        self.warden2 = self.warden('w2@lpu.in', self.h2)
        self._ids = itertools.count(1)

    def hostel(self, code, policy, capacity=3):
        hostel = Hostel.objects.create(
            university=self.university, name=f'Hostel {code}', code=code,
            gender_policy=policy, status=HostelStatus.ACTIVE)
        block = Block.objects.create(hostel=hostel, name='Block A')
        floor = Floor.objects.create(block=block, floor_number=1)
        return hostel, self.room(floor, '101', capacity)

    @staticmethod
    def room(floor, number, capacity):
        room = Room.objects.create(floor=floor, room_number=number, capacity=capacity)
        for letter in 'ABCDEFGH'[:capacity]:
            Bed.objects.get_or_create(room=room, bed_identifier=letter)
        return room

    @staticmethod
    def warden(email, hostel):
        user = User.objects.create_user(email=email, password='x', role=Role.WARDEN)
        WardenAssignment.objects.create(user=user, hostel=hostel)
        return user

    def student(self, room=None, gender=Gender.MALE):
        sid = f'T{next(self._ids):04d}'
        registry = StudentRegistry.objects.create(
            student_id=sid, full_name=f'Student {sid}', institutional_email=f'{sid.lower()}@lpu.in',
            gender=gender, date_of_birth=datetime.date(2005, 1, 1), branch=self.branch, batch=self.batch,
        )
        user = User.objects.create_user(
            email=f'{sid.lower()}@lpu.in', password='x', role=Role.STUDENT, student_id_login=sid)
        profile = StudentProfile.objects.create(user=user, registry=registry)
        if room:
            bed = room.beds.filter(status=BedStatus.VACANT).first()
            application = HostelApplication.objects.create(
                student=profile, cycle=self.cycle, status=ApplicationStatus.ALLOCATED)
            Allocation.objects.create(
                student=profile, bed=bed, application=application, cycle=self.cycle, allocated_by=self.admin,
                start_date=datetime.date(2026, 8, 1), end_date=datetime.date(2027, 5, 31), is_active=True,
            )
            bed.status = BedStatus.OCCUPIED
            bed.save()
        return profile

    def applied(self, room):
        """Student whose first choice is ``room``."""
        student = self.student()
        application = HostelApplication.objects.create(student=student, cycle=self.cycle)
        application.choices.create(hostel=room.floor.block.hostel, room=room, priority=1)
        return student


@pytest.fixture
def world():
    return World()


def post(client, user, name, data=None, **kwargs):
    if user is not None:
        client.force_login(getattr(user, 'user', user))
    else:
        client.logout()
    return client.post(reverse(f'api:{name}', kwargs=kwargs or None), data, content_type='application/json')


def get(client, user, name, params=None):
    client.force_login(getattr(user, 'user', user))
    return client.get(reverse(f'api:{name}'), params or {})


def pass_payload(**overrides):
    leave = timezone.now() + datetime.timedelta(hours=2)
    return {
        'pass_type': 'OUTSTATION_PASS', 'destination': 'City', 'reason': 'Books',
        'departure_date': leave.isoformat(),
        'expected_return_date': (leave + datetime.timedelta(hours=4)).isoformat(),
        **overrides,
    }


def make_pass(student):
    now = timezone.now()
    return GatePass.objects.create(
        student=student, destination='City', reason='Books',
        departure_date=now, expected_return_date=now + datetime.timedelta(hours=3))


class TestGatePass:
    def test_student_cannot_decide_any_pass(self, client, world):
        owner, other = world.student(world.room1), world.student(world.room1)
        gate_pass = make_pass(owner)
        for user in (owner, other):
            for action in ('warden_approve', 'warden_reject', 'parent_consent', 'security_exit', 'security_return'):
                assert post(client, user, 'gatepass_action', {'action': action}, pk=gate_pass.pk).status_code == 403
        gate_pass.refresh_from_db()
        assert gate_pass.status == 'SUBMITTED'

    def test_only_the_owner_can_cancel(self, client, world):
        owner, other = world.student(world.room1), world.student(world.room1)
        gate_pass = make_pass(owner)
        assert post(client, other, 'gatepass_action', {'action': 'cancel'}, pk=gate_pass.pk).status_code == 404
        assert post(client, owner, 'gatepass_action', {'action': 'cancel'}, pk=gate_pass.pk).status_code == 200

    def test_warden_is_limited_to_assigned_hostel(self, client, world):
        gate_pass = make_pass(world.student(world.room1))
        assert get(client, world.warden1, 'gatepass_list').json()['gate_passes'][0]['id'] == gate_pass.pk
        assert get(client, world.warden2, 'gatepass_list').json()['gate_passes'] == []
        assert len(get(client, world.admin, 'gatepass_list').json()['gate_passes']) == 1
        action = {'action': 'warden_approve'}
        assert post(client, world.warden2, 'gatepass_action', action, pk=gate_pass.pk).status_code == 404
        assert post(client, world.warden1, 'gatepass_action', action, pk=gate_pass.pk).status_code == 200

    def test_steps_must_happen_in_order_and_code_appears_after_approval(self, client, world):
        owner = world.student(world.room1)
        gate_pass = make_pass(owner)

        def act(action):
            return post(client, world.warden1, 'gatepass_action', {'action': action}, pk=gate_pass.pk).status_code

        def code():
            return get(client, owner, 'gatepass_list').json()['gate_passes'][0]['qr_token']

        assert act('security_exit') == 400
        assert code() is None
        assert act('warden_approve') == 200
        assert code()
        assert act('warden_approve') == 400
        assert act('security_exit') == 200
        assert act('security_return') == 200
        assert act('warden_approve') == 400
        assert code() is None

    def test_request_validation(self, client, world):
        resident, applicant = world.student(world.room1), world.student()
        past = timezone.now() - datetime.timedelta(days=2)
        bad = [
            pass_payload(pass_type='HOLIDAY'),
            pass_payload(departure_date=past.isoformat()),
            pass_payload(expected_return_date=past.isoformat()),
            pass_payload(departure_date='2026-13-45T99:00'),
            pass_payload(departure_date=5),
            pass_payload(destination=''),
            pass_payload(destination='x' * 201),
            [1, 2],
        ]
        for payload in bad:
            assert post(client, resident, 'gatepass_list', payload).status_code == 400, payload
        assert post(client, applicant, 'gatepass_list', pass_payload()).status_code == 400
        assert post(client, world.warden1, 'gatepass_list', pass_payload()).status_code == 403
        assert GatePass.objects.count() == 0

        assert post(client, resident, 'gatepass_list', pass_payload(pass_type='NIGHT_OUT')).status_code == 201
        assert GatePass.objects.get().pass_type == 'OUTSTATION_PASS'


class TestMaintenanceTickets:
    payload = {'category': 'PLUMBING', 'priority': 'HIGH', 'title': 'Tap', 'description': 'Leaks'}

    def test_update_needs_staff_of_that_hostel(self, client, world):
        resident = world.student(world.room1)
        assert post(client, resident, 'rms_tickets', self.payload).status_code == 201
        ticket = RMSTicket.objects.get()
        done = {'status': 'RESOLVED'}
        assert post(client, None, 'rms_ticket_update', done, pk=ticket.pk).status_code == 401
        assert post(client, resident, 'rms_ticket_update', done, pk=ticket.pk).status_code == 403
        assert post(client, world.warden2, 'rms_ticket_update', done, pk=ticket.pk).status_code == 404
        ticket.refresh_from_db()
        assert ticket.status == 'OPEN'
        assert post(client, world.warden1, 'rms_ticket_update', done, pk=ticket.pk).status_code == 200
        assert get(client, world.warden2, 'rms_tickets').json()['tickets'] == []

    def test_ticket_uses_the_reporters_room_only(self, client, world):
        resident, applicant = world.student(world.room1), world.student()
        assert post(client, applicant, 'rms_tickets', self.payload).status_code == 400
        assert post(client, resident, 'rms_tickets', {**self.payload, 'room_id': world.room2.pk}).status_code == 201
        assert RMSTicket.objects.get().room == world.room1

    def test_invalid_values_rejected_and_numbers_stay_unique(self, client, world):
        resident = world.student(world.room1)
        for change in ({'category': 'NOPE'}, {'priority': 'SOON'}, {'title': ' '}, {'title': 'x' * 201}):
            assert post(client, resident, 'rms_tickets', {**self.payload, **change}).status_code == 400
        for _ in range(2):
            assert post(client, resident, 'rms_tickets', self.payload).status_code == 201
        RMSTicket.objects.order_by('pk').first().delete()
        assert post(client, resident, 'rms_tickets', self.payload).status_code == 201


class TestApplications:
    def submit(self, client, student, *choices):
        return post(client, student, 'applications', {'choices': list(choices)})

    def test_malformed_choices_are_refused(self, client, world):
        student = world.student()
        h1, h2 = world.h1.pk, world.h2.pk
        bad = [
            [None],
            [{'priority': 7, 'hostel_id': h1}],
            [{'hostel_id': h1}],
            [{'priority': 1, 'hostel_id': 'abc'}],
            [{'priority': 1, 'hostel_id': h1, 'room_id': 99999}],
            [{'priority': 1, 'hostel_id': h1, 'room_id': world.room2.pk}],
            [{'priority': 1, 'hostel_id': world.girls.pk}],
            [{'priority': 1, 'hostel_id': h1}, {'priority': 2, 'hostel_id': h1}],
            [{'priority': 1, 'hostel_id': h1}, {'priority': 1, 'hostel_id': h2}],
        ]
        for choices in bad:
            assert self.submit(client, student, *choices).status_code == 400, choices
        assert post(client, student, 'applications', {'choices': 'x'}).status_code == 400
        assert HostelApplication.objects.count() == 0

    def test_full_room_is_refused(self, client, world):
        world.room1.beds.update(status=BedStatus.OCCUPIED)
        choice = {'priority': 1, 'hostel_id': world.h1.pk, 'room_id': world.room1.pk}
        assert self.submit(client, world.student(), choice).status_code == 400

    def test_closed_window_is_refused_and_reported(self, client, world):
        student = world.student()
        assert get(client, student, 'applications').json()['active_cycle']['is_open'] is True
        world.cycle.application_end = timezone.now() - datetime.timedelta(hours=1)
        world.cycle.save()
        assert get(client, student, 'applications').json()['active_cycle']['is_open'] is False
        response = self.submit(client, student, {'priority': 1, 'hostel_id': world.h1.pk})
        assert response.status_code == 400
        assert 'closed' in response.json()['error']

    def test_student_can_reapply_after_rejection(self, client, world):
        student = world.student()
        assert self.submit(client, student, {'priority': 1, 'hostel_id': world.h1.pk}).status_code == 201
        application = HostelApplication.objects.get()
        application.status = ApplicationStatus.REJECTED
        application.save()
        status = get(client, student, 'dashboard_summary').json()['student_status']
        assert status['has_active_application'] is False

        assert self.submit(client, student, {'priority': 1, 'hostel_id': world.h2.pk}).status_code == 201
        application.refresh_from_db()
        assert application.status == ApplicationStatus.SUBMITTED
        assert [c.hostel for c in application.choices.all()] == [world.h2]
        assert application.status_history.count() == 2


class TestRoommates:
    def ask(self, client, sender, receiver):
        assert post(client, sender, 'roommates_send_request',
                    {'target_student_id': receiver.student_id}).status_code == 200
        return RoommateRequest.objects.get(sender=sender, receiver=receiver).pk

    def test_group_owner_accepting_adds_the_sender(self, client, world):
        a, b, c = (world.applied(world.room1) for _ in range(3))
        assert post(client, b, 'roommates_respond_request', {'action': 'ACCEPT'},
                    pk=self.ask(client, a, b)).status_code == 200
        assert post(client, a, 'roommates_respond_request', {'action': 'ACCEPT'},
                    pk=self.ask(client, c, a)).status_code == 200
        group = RoommateGroup.objects.get()
        assert set(RoommateGroupMember.objects.values_list('student_id', flat=True)) == {a.pk, b.pk, c.pk}
        assert group.is_confirmed

    def test_single_room_cannot_hold_a_group(self, client, world):
        single = world.room(world.room1.floor, '102', 1)
        a, b = world.applied(single), world.applied(single)
        # Such a request can no longer be sent, but older ones may still be waiting for an answer.
        pending = RoommateRequest.objects.create(sender=a, receiver=b, cycle=world.cycle)
        response = post(client, b, 'roommates_respond_request', {'action': 'ACCEPT'}, pk=pending.pk)
        assert response.status_code == 400
        assert RoommateGroup.objects.count() == 0

    def test_odd_bodies_do_not_crash(self, client, world):
        student = world.student()
        for body in ([1], 'text', 5, {'target_student_id': ['x']}, {'target_student_id': 12345}):
            assert post(client, student, 'roommates_send_request', body).status_code == 400


class TestPublicInputs:
    def test_room_filter_ignores_a_bad_hostel_id(self, client, world):
        response = client.get(reverse('api:rooms_catalog'), {'hostel_id': 'abc'})
        assert response.status_code == 200
        assert response.json()['rooms'] == []

    def test_calculator_reports_bad_input(self, client):
        url = reverse('api:economics_calculator')
        for params in (
            {'seater_count': 'abc'}, {'estimated_kwh': 'abc'}, {'estimated_kwh': 'NaN'},
            {'seater_count': 1, 'cooling_type': 'AIR_COOLED'},
        ):
            assert client.get(url, params).status_code == 400, params

    def test_login_body_shapes(self, client):
        for body in ([1], {'email_or_id': 5, 'password': 5}, {}):
            assert post(client, None, 'auth_login', body).status_code in (400, 401)


# --- Bed allotment, gate log, leaving a group, production safety -----------------

STAY = {'start_date': '2026-08-01', 'end_date': '2027-05-31'}


def waiting(world, room=None, hostel=None, **kwargs):
    """A student with a submitted application for one room or hostel."""
    student = world.student(**kwargs)
    application = HostelApplication.objects.create(
        student=student, cycle=world.cycle, status=ApplicationStatus.SUBMITTED)
    application.choices.create(priority=1, hostel=hostel or room.floor.block.hostel, room=room)
    return student, application


def login_as(client, user):
    client.force_login(user, backend='django.contrib.auth.backends.ModelBackend')
    return client


def assign(client, application, **body):
    return client.post(
        reverse('api:allotment_assign', args=[application.pk]), {**STAY, **body}, content_type='application/json')


def make_group(world, room, count):
    group = RoommateGroup.objects.create(cycle=world.cycle, target_room=room, is_confirmed=True)
    people = [waiting(world, room) for _ in range(count)]
    for student, _application in people:
        RoommateGroupMember.objects.create(group=group, student=student)
    return group, people


def test_admin_allots_a_bed(client):
    world = World()
    student, application = waiting(world, world.room1)
    login_as(client, world.admin)
    listed = client.get(reverse('api:allotments')).json()
    assert [a['id'] for a in listed['applications']] == [application.pk]
    response = assign(client, application)
    assert response.status_code == 200, response.content
    application.refresh_from_db()
    assert application.status == ApplicationStatus.ALLOCATED
    assert student.allocations.get(is_active=True).bed.room == world.room1
    assert client.get(reverse('api:allotments')).json()['total'] == 0
    assert assign(client, application).status_code == 404


def test_only_delegated_wardens_allot_and_only_in_their_hostels(client):
    world = World()
    student, application = waiting(world, world.room1)
    login_as(client, world.warden1)
    assert client.get(reverse('api:allotments')).json()['can_assign'] is False
    assert assign(client, application).status_code == 403

    WardenAssignment.objects.update(can_approve_allocation=True)
    login_as(client, world.warden2)
    assert client.get(reverse('api:allotments')).json()['total'] == 0
    assert assign(client, application).status_code == 404

    # Second choice is warden 2's hostel, but the free bed is in hostel 1: nothing may be saved.
    application.choices.create(priority=2, hostel=world.h2)
    assert assign(client, application).status_code == 400
    assert not student.allocations.exists()
    assert world.room1.beds.filter(status=BedStatus.VACANT).count() == 3

    login_as(client, world.warden1)
    assert assign(client, application).status_code == 200


def test_students_and_visitors_cannot_allot(client):
    world = World()
    student, application = waiting(world, world.room1)
    assert assign(client, application).status_code == 401
    login_as(client, student.user)
    assert assign(client, application).status_code == 403
    assert client.get(reverse('api:allotments')).status_code == 403


def test_group_is_allotted_together(client):
    world = World()
    _group, people = make_group(world, world.room1, 2)
    login_as(client, world.admin)
    response = assign(client, people[0][1])
    assert response.status_code == 200, response.content
    assert len(response.json()['allotted']) == 2
    assert {s.allocations.get().bed.room_id for s, _ in people} == {world.room1.pk}


def test_group_is_refused_as_a_whole_when_the_room_is_too_full(client):
    world = World()
    _group, people = make_group(world, world.room1, 2)
    world.room1.beds.exclude(bed_identifier='A').update(status=BedStatus.OCCUPIED)
    login_as(client, world.admin)
    assert assign(client, people[0][1]).status_code == 400
    assert not Allocation.objects.exists()


def test_ineligible_student_gets_a_reason_not_a_crash(client):
    world = World()
    student, application = waiting(world, world.room1)
    student.registry.enrollment_status = 'SUSPENDED'
    student.registry.save()
    login_as(client, world.admin)
    response = assign(client, application)
    assert response.status_code == 400
    assert 'inactive or suspended' in response.json()['error']


def test_rooms_under_maintenance_are_not_allotted(client):
    world = World()
    _student, application = waiting(world, world.room1)
    Room.objects.filter(pk=world.room1.pk).update(status='MAINTENANCE')
    login_as(client, world.admin)
    assert assign(client, application).json()['allotted'] == []
    application.refresh_from_db()
    assert application.status == ApplicationStatus.WAITLISTED


@pytest.mark.parametrize('dates', [
    {'start_date': ''}, {'end_date': 'soon'}, {'end_date': '2026-13-45'}, {'end_date': '2026-08-01'}, {'start_date': 5},
])
def test_allotment_dates_are_checked(client, dates):
    world = World()
    _student, application = waiting(world, world.room1)
    login_as(client, world.admin)
    assert assign(client, application, **dates).status_code == 400
    assert not Allocation.objects.exists()


def test_gate_exit_only_while_the_pass_is_valid(client):
    world = World()
    student = world.student(world.room1)
    now = timezone.now()

    def gate(departs, returns, action='security_exit'):
        gate_pass = GatePass.objects.create(
            student=student, destination='Home', reason='x', status='APPROVED',
            departure_date=now + departs, expected_return_date=now + returns)
        return gate_pass, client.post(
            reverse('api:gatepass_action', args=[gate_pass.pk]), {'action': action}, content_type='application/json')

    hour, day = datetime.timedelta(hours=1), datetime.timedelta(days=1)
    login_as(client, world.warden1)
    assert gate(2 * day, 3 * day)[1].status_code == 400
    assert gate(-2 * day, -day)[1].status_code == 400
    gate_pass, response = gate(-hour, day)
    assert response.status_code == 200
    response = client.post(
        reverse('api:gatepass_action', args=[gate_pass.pk]), {'action': 'security_return'},
        content_type='application/json')
    assert response.json()['status'] == 'CLOSED_RETURNED'
    gate_pass.refresh_from_db()
    assert gate_pass.actual_exit_time and gate_pass.actual_return_time


def test_open_passes_are_never_pushed_off_the_staff_list(client):
    world = World()
    student = world.student(world.room1)
    now = timezone.now()
    common = dict(student=student, destination='Home', reason='x', departure_date=now, expected_return_date=now)
    outside = GatePass.objects.create(status='ACTIVE_OUTSIDE', **common)
    for _ in range(65):
        GatePass.objects.create(status='CLOSED_RETURNED', **common)
    login_as(client, world.warden1)
    ids = [p['id'] for p in client.get(reverse('api:gatepass_list')).json()['gate_passes']]
    assert outside.pk in ids and len(ids) == 31


def leave(client):
    return client.post(reverse('api:roommates_leave_group'), {}, content_type='application/json')


def test_leaving_a_group(client):
    world = World()
    group, people = make_group(world, world.room1, 3)
    login_as(client, people[0][0].user)
    assert leave(client).status_code == 200
    group.refresh_from_db()
    assert group.members.count() == 2 and group.is_confirmed is False
    assert leave(client).status_code == 400

    login_as(client, people[1][0].user)
    assert leave(client).status_code == 200
    assert not RoommateGroup.objects.exists()


def test_cannot_leave_a_group_after_getting_a_bed(client):
    world = World()
    group, people = make_group(world, world.room1, 2)
    login_as(client, world.admin)
    assert assign(client, people[0][1]).status_code == 200
    login_as(client, people[0][0].user)
    assert leave(client).status_code == 400
    assert group.members.count() == 2


def test_no_request_for_a_single_room(client):
    world = World()
    single = world.room(world.room1.floor, '199', 1)
    sender, _ = waiting(world, single)
    receiver, _ = waiting(world, world.room1)
    login_as(client, sender.user)
    response = client.post(
        reverse('api:roommates_send_request'), {'target_student_id': receiver.student_id},
        content_type='application/json')
    assert response.status_code == 400 and 'single room' in response.json()['error']
    assert not RoommateRequest.objects.exists()


def test_old_master_passwords_no_longer_work(client, settings):
    settings.DEBUG = True
    World()
    for password in ('Password123!', 'Pass1234!', 'Admin@1234', 'Admin123!'):
        response = client.post(
            reverse('api:auth_login'), {'email_or_id': 'admin.t@lpu.in', 'password': password},
            content_type='application/json')
        assert response.status_code == 401


def test_unlisted_sites_cannot_use_the_api(client):
    response = client.get(reverse('api:auth_csrf'), HTTP_ORIGIN='https://someone-else.vercel.app')
    assert 'access-control-allow-origin' not in response.headers


def test_demo_password_is_refused_when_not_allowed(settings):
    from django.core.management import CommandError, call_command
    settings.DEMO_PASSWORD_ALLOWED = False
    with pytest.raises(CommandError):
        call_command('seed_demo_data')
    assert not User.objects.exists()


@pytest.mark.django_db
def test_sync_passwords_changes_only_demo_accounts(settings):
    from django.core.management import CommandError, call_command
    from apps.hostels.management.commands.seed_demo_data import DEMO_STAFF_EMAILS, DEMO_STUDENT_EMAILS
    demo_emails = DEMO_STAFF_EMAILS + DEMO_STUDENT_EMAILS
    settings.DEMO_PASSWORD_ALLOWED = False
    call_command('seed_demo_data', password='First-pass-123')
    assert set(User.objects.values_list('email', flat=True)) == set(demo_emails)
    other = User.objects.create_user(email='someone@example.com', password='Own-pass-123')

    # Without the flag, existing accounts keep their password.
    call_command('seed_demo_data', if_empty=True, password='Second-pass-123')
    assert User.objects.get(email='admin@lpu.in').check_password('First-pass-123')

    # Spaces and line breaks pasted around the password are ignored.
    call_command('seed_demo_data', if_empty=True, sync_passwords=True, password=' Second-pass-123\n')
    assert all(u.check_password('Second-pass-123') for u in User.objects.filter(email__in=demo_emails))
    other.refresh_from_db()
    assert other.check_password('Own-pass-123')

    # The same password again changes nothing, so nobody is signed out.
    before = User.objects.get(email='admin@lpu.in').password
    call_command('seed_demo_data', if_empty=True, sync_passwords=True, password='Second-pass-123')
    assert User.objects.get(email='admin@lpu.in').password == before

    # The public password and an empty one are still refused.
    for refused in ('Password123!', '', ' '):
        with pytest.raises(CommandError):
            call_command('seed_demo_data', if_empty=True, sync_passwords=True, password=refused)
    assert User.objects.get(email='admin@lpu.in').check_password('Second-pass-123')


@pytest.mark.django_db
def test_demo_students_can_have_their_own_password(settings):
    from django.core.management import CommandError, call_command
    from apps.hostels.management.commands.seed_demo_data import DEMO_STAFF_EMAILS, DEMO_STUDENT_EMAILS
    settings.DEMO_PASSWORD_ALLOWED = False

    def accepted(password):
        return {u.email for u in User.objects.all() if u.check_password(password)}

    call_command('seed_demo_data', password='Staff-pass-123', student_password='Student-pass-123')
    assert accepted('Staff-pass-123') == set(DEMO_STAFF_EMAILS)
    assert accepted('Student-pass-123') == set(DEMO_STUDENT_EMAILS)

    call_command('seed_demo_data', if_empty=True, sync_passwords=True,
                 password='Staff-pass-123', student_password=' Shared-pass-123\n')
    assert accepted('Staff-pass-123') == set(DEMO_STAFF_EMAILS)
    assert accepted('Shared-pass-123') == set(DEMO_STUDENT_EMAILS)

    # A shared student password must never open the admin account.
    with pytest.raises(CommandError):
        call_command('seed_demo_data', if_empty=True, sync_passwords=True,
                     password='Staff-pass-123', student_password='Staff-pass-123')

    # Left empty, the students use the same password as the staff.
    call_command('seed_demo_data', if_empty=True, sync_passwords=True, password='Staff-pass-123', student_password='')
    assert accepted('Staff-pass-123') == set(DEMO_STAFF_EMAILS + DEMO_STUDENT_EMAILS)
