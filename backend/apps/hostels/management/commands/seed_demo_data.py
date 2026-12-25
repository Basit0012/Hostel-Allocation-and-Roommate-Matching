"""
Management command to seed realistic demonstration and development data.
Generates universities, degree programs, student registry, user accounts,
hostel buildings, rooms, beds, roommate preferences, applications, and allocations.
"""
import datetime
from django.conf import settings
from django.db import transaction
from django.core.management.base import BaseCommand, CommandError
from django.contrib.auth import get_user_model
from django.utils import timezone

from apps.accounts.models import Role
from apps.academics.models import (
    University, Department, DegreeProgram, Branch,
    AdmissionBatch, StudentRegistry, Gender, EnrollmentStatus
)
from apps.students.models import StudentProfile
from apps.hostels.models import (
    Hostel, Block, Floor, Room, Bed, BedStatus, RoomCategory,
    GenderPolicy, HostelStatus, WashroomType, RoomStatus,
    Facility, RoomFacility, WardenAssignment
)
from apps.applications.models import (
    AccommodationCycle, HostelApplication, ApplicationStatus,
    ApplicationChoice, ApplicationStatusHistory
)
from apps.roommates.models import RoommatePreference, FoodPreference
from apps.allocations.models import Allocation
from apps.notifications.models import Notification, NotificationType

User = get_user_model()

DEMO_PASSWORD = 'Password123!'

DEMO_STAFF_EMAILS = ('admin@lpu.in', 'warden.boys@lpu.in', 'warden.girls@lpu.in')
DEMO_STUDENT_EMAILS = (
    'arjun.sharma@lpu.in', 'rohit.verma@lpu.in', 'vikram.singh@lpu.in',
    'aman.gupta@lpu.in', 'priya.patel@lpu.in', 'ananya.sen@lpu.in',
)


class Command(BaseCommand):
    help = 'Seeds database with comprehensive university hostel demo data.'

    def add_arguments(self, parser):
        parser.add_argument('--password', help='Password for the new demo accounts. Required in production.')
        parser.add_argument(
            '--student-password',
            help='Separate password for the demo students, safe to share. Defaults to --password.',
        )
        parser.add_argument('--if-empty', action='store_true', help='Do nothing when hostels already exist.')
        parser.add_argument(
            '--sync-passwords', action='store_true',
            help='Also set these passwords on the demo accounts that already exist.',
        )

    def sync_passwords(self, password, student_password):
        changed = 0
        for emails, new_password in ((DEMO_STAFF_EMAILS, password), (DEMO_STUDENT_EMAILS, student_password)):
            for user in User.objects.filter(email__in=emails):
                # Saving an unchanged password would sign everyone out.
                if not user.check_password(new_password):
                    user.set_password(new_password)
                    user.save(update_fields=['password'])
                    changed += 1
        self.stdout.write(f'Demo account passwords updated: {changed}.')

    def handle(self, *args, **options):
        skip_seeding = options['if_empty'] and Hostel.objects.exists()
        if skip_seeding:
            self.stdout.write('Hostels already exist, so no demo data was added.')
            if not options['sync_passwords']:
                return

        # A space or line break pasted around the password would make sign-in fail.
        password = (options['password'] or '').strip() or DEMO_PASSWORD
        if password == DEMO_PASSWORD and not settings.DEMO_PASSWORD_ALLOWED:
            raise CommandError('The demo password is public. Choose your own with --password "...".')
        student_password = (options['student_password'] or '').strip()
        if student_password == password and not settings.DEMO_PASSWORD_ALLOWED:
            raise CommandError('The student password must differ from the admin and warden password.')
        student_password = student_password or password

        if options['sync_passwords']:
            self.sync_passwords(password, student_password)
        if skip_seeding:
            return

        self.stdout.write(self.style.NOTICE("Seeding comprehensive demo data for Hostel Allocation System..."))

        # 1. Academics
        univ, _ = University.objects.get_or_create(
            code='LPU',
            defaults={'name': 'Lovely Professional University'}
        )

        dept_eng, _ = Department.objects.get_or_create(
            university=univ, code='ENG',
            defaults={'name': 'School of Computer Science & Engineering'}
        )
        dept_bio, _ = Department.objects.get_or_create(
            university=univ, code='BIO',
            defaults={'name': 'School of Bioengineering & Biosciences'}
        )
        dept_mgt, _ = Department.objects.get_or_create(
            university=univ, code='MGT',
            defaults={'name': 'Mittal School of Business'}
        )

        prog_btech, _ = DegreeProgram.objects.get_or_create(
            department=dept_eng, name='B.Tech CSE', defaults={'duration_years': 4}
        )
        prog_biot, _ = DegreeProgram.objects.get_or_create(
            department=dept_bio, name='B.Tech Biotechnology', defaults={'duration_years': 4}
        )
        prog_mba, _ = DegreeProgram.objects.get_or_create(
            department=dept_mgt, name='MBA', defaults={'duration_years': 2}
        )

        branch_cse, _ = Branch.objects.get_or_create(program=prog_btech, code='CSE', defaults={'name': 'Computer Science'})
        branch_ai, _ = Branch.objects.get_or_create(program=prog_btech, code='AI', defaults={'name': 'Artificial Intelligence'})
        branch_bt, _ = Branch.objects.get_or_create(program=prog_biot, code='BT', defaults={'name': 'Biotechnology'})
        branch_mkt, _ = Branch.objects.get_or_create(program=prog_mba, code='MKT', defaults={'name': 'Marketing'})

        batch_2024, _ = AdmissionBatch.objects.get_or_create(program=prog_btech, year=2024)
        batch_2025, _ = AdmissionBatch.objects.get_or_create(program=prog_btech, year=2025)

        # 2. Accommodation Cycle
        cycle, _ = AccommodationCycle.objects.get_or_create(
            academic_year='2026-2027', semester=1,
            defaults={
                'name': 'Academic Year 2026-27 (Fall Semester)',
                'application_start': timezone.now() - datetime.timedelta(days=7),
                'application_end': timezone.now() + datetime.timedelta(days=30),
                'is_active': True
            }
        )

        # Re-running the command reopens a demo cycle whose application window has passed
        if cycle.application_end < timezone.now():
            cycle.application_end = timezone.now() + datetime.timedelta(days=30)
            cycle.save(update_fields=['application_end'])

        # 3. Facilities
        fac_wifi, _ = Facility.objects.get_or_create(name='High-Speed Wi-Fi', defaults={'description': 'High-speed wireless internet connection.'})
        fac_ac, _ = Facility.objects.get_or_create(name='Air Conditioning', defaults={'description': 'Climate-controlled air conditioning.'})
        fac_balcony, _ = Facility.objects.get_or_create(name='Private Balcony', defaults={'description': 'Outdoor balcony with campus view.'})
        fac_geyser, _ = Facility.objects.get_or_create(name='Geyser / Hot Water', defaults={'description': 'Instant hot water heating unit.'})

        # 4. Hostels Fleet (LPU Boys Hostels BH-1..BH-8 & Girls Hostels GH-1..GH-6)
        boys_hostels_info = [
            ('BH-1', 'Shivalik Boys Hostel (BH-1)', 'Premier multi-storey residential tower for male undergraduate scholars featuring air-conditioned suites and recreational amenities.'),
            ('BH-2', 'Himalaya Boys Hostel (BH-2)', 'Quiet academic residence with spacious rooms, attached washrooms, and high-speed fiber optic connectivity.'),
            ('BH-3', 'Vindhyachal Boys Hostel (BH-3)', 'Dynamic student accommodation hub with sports courts, study halls, and air-cooled standard suites.'),
            ('BH-4', 'Aravali Boys Hostel (BH-4)', 'Modern high-rise residential wing with smart laundry access, attached washrooms, and all-weather dining.'),
            ('BH-5', 'Nilgiri Boys Hostel (BH-5)', 'Dedicated upperclassmen scholars residence with specialized study pods and quiet floor protocols.'),
            ('BH-6', 'Satpura Boys Hostel (BH-6)', 'Spacious accommodation equipped with solar water heating, high-speed Wi-Fi, and studio configurations.'),
            ('BH-7', 'Sahyadri Boys Hostel (BH-7)', 'Lively complex close to university athletic facilities with gym access, cooler, and AC options.'),
            ('BH-8', 'Karakoram Boys Hostel (BH-8)', 'Contemporary multi-block hostel offering standard, studio, and dormitory configurations for senior batches.'),
        ]

        girls_hostels_info = [
            ('GH-1', 'Nilgiri Girls Hostel (GH-1)', 'Modern, secure residential facility with 24x7 security, biometric access, fitness gym, and indoor recreation halls.'),
            ('GH-2', 'Himalaya Girls Hostel (GH-2)', 'Peaceful residential living with spacious rooms, attached pantry setups, and lush garden surroundings.'),
            ('GH-3', 'Ganga Girls Hostel (GH-3)', 'Secure academic residential complex featuring air-conditioned studio apartments and attached washrooms.'),
            ('GH-4', 'Yamuna Girls Hostel (GH-4)', 'Centrally located complex with multi-tier seating, recreational activity areas, and round-the-clock wardens.'),
            ('GH-5', 'Kaveri Girls Hostel (GH-5)', 'Modern student housing offering air-cooled and air-conditioned standard options with high-speed internet.'),
            ('GH-6', 'Saraswati Girls Hostel (GH-6)', 'Premier girls residential facility with biometric security, reading library, and attached washroom suites.'),
        ]

        # Blueprint room configurations representing LPU 10-month session fee catalog
        room_blueprint_floor1 = [
            # 1-Seaters
            ('101', 1, RoomCategory.STANDARD, True, WashroomType.ATTACHED),
            ('102', 1, RoomCategory.STUDIO_APARTMENT, True, WashroomType.ATTACHED),
            # 2-Seaters
            ('103', 2, RoomCategory.STANDARD, True, WashroomType.ATTACHED),
            ('104', 2, RoomCategory.STANDARD, False, WashroomType.SHARED),
            ('105', 2, RoomCategory.STUDIO_APARTMENT, True, WashroomType.ATTACHED),
            # 3-Seaters
            ('106', 3, RoomCategory.STANDARD, True, WashroomType.ATTACHED),
            ('107', 3, RoomCategory.STANDARD, False, WashroomType.SHARED),
            ('108', 3, RoomCategory.STUDIO_APARTMENT, True, WashroomType.ATTACHED),
        ]

        room_blueprint_floor2 = [
            # 4-Seaters
            ('201', 4, RoomCategory.STANDARD, True, WashroomType.ATTACHED),
            ('202', 4, RoomCategory.STANDARD, False, WashroomType.SHARED),
            ('203', 4, RoomCategory.STUDIO_APARTMENT, True, WashroomType.ATTACHED),
            # 5-Seaters
            ('204', 5, RoomCategory.STANDARD, True, WashroomType.ATTACHED),
            ('205', 5, RoomCategory.STANDARD, False, WashroomType.SHARED),
            # 6, 7, 8 Seaters & Dormitories
            ('206', 6, RoomCategory.STANDARD, True, WashroomType.ATTACHED),
            ('207', 6, RoomCategory.STANDARD, False, WashroomType.SHARED),
            ('208', 7, RoomCategory.STANDARD, False, WashroomType.SHARED),
            ('209', 8, RoomCategory.DORMITORY, False, WashroomType.SHARED),
        ]

        boys_hostel_objects = []
        girls_hostel_objects = []

        def populate_hostel(hostel_obj, is_female=False):
            blocks = ['Block A', 'Block B'] if not is_female else ['Wing Alpha', 'Wing Beta']
            expected_beds = sum(cap for _, cap, *_ in (room_blueprint_floor1 + room_blueprint_floor2)) * len(blocks)
            if Bed.objects.filter(room__floor__block__hostel=hostel_obj).count() >= expected_beds:
                return

            with transaction.atomic():
                total_beds_created = 0
                prefix = 'G-' if is_female else ''

                for block_name in blocks:
                    block, _ = Block.objects.get_or_create(hostel=hostel_obj, name=block_name)
                    for floor_num, blueprint in [(1, room_blueprint_floor1), (2, room_blueprint_floor2)]:
                        floor, _ = Floor.objects.get_or_create(block=block, floor_number=floor_num)

                        rooms_to_insert = [
                            Room(
                                floor=floor,
                                room_number=f"{prefix}{r_num}",
                                capacity=cap,
                                category=cat,
                                washroom_type=washroom,
                                is_air_conditioned=is_ac,
                                status=RoomStatus.AVAILABLE,
                            )
                            for r_num, cap, cat, is_ac, washroom in blueprint
                        ]
                        Room.objects.bulk_create(rooms_to_insert, ignore_conflicts=True)
                        rooms_by_num = {
                            r.room_number: r for r in Room.objects.filter(floor=floor)
                        }

                        facilities_to_insert = []
                        beds_to_insert = []
                        for r_num, cap, cat, is_ac, washroom in blueprint:
                            room = rooms_by_num[f"{prefix}{r_num}"]
                            if room.category != cat:
                                room.category = cat
                                room.save(update_fields=['category'])

                            facs_to_add = [fac_wifi]
                            if is_ac:
                                facs_to_add.append(fac_ac)
                            if washroom == WashroomType.ATTACHED:
                                facs_to_add.append(fac_geyser)
                            if cat == RoomCategory.STUDIO_APARTMENT:
                                facs_to_add.append(fac_balcony)

                            for f in facs_to_add:
                                facilities_to_insert.append(RoomFacility(room=room, facility=f))

                            for b_idx in range(cap):
                                beds_to_insert.append(
                                    Bed(
                                        room=room,
                                        bed_identifier=chr(ord('A') + b_idx),
                                        status=BedStatus.VACANT,
                                    )
                                )
                                total_beds_created += 1

                        RoomFacility.objects.bulk_create(facilities_to_insert, ignore_conflicts=True)
                        Bed.objects.bulk_create(beds_to_insert, ignore_conflicts=True)

                hostel_obj.total_capacity = total_beds_created
                hostel_obj.save(update_fields=['total_capacity'])

        # Seed Boys Hostels
        for code, name, desc in boys_hostels_info:
            h, _ = Hostel.objects.get_or_create(
                code=code,
                defaults={
                    'university': univ,
                    'name': name,
                    'gender_policy': GenderPolicy.MALE,
                    'status': HostelStatus.ACTIVE,
                    'total_capacity': 150,
                    'description': desc
                }
            )
            populate_hostel(h, is_female=False)
            boys_hostel_objects.append(h)

        # Seed Girls Hostels
        for code, name, desc in girls_hostels_info:
            h, _ = Hostel.objects.get_or_create(
                code=code,
                defaults={
                    'university': univ,
                    'name': name,
                    'gender_policy': GenderPolicy.FEMALE,
                    'status': HostelStatus.ACTIVE,
                    'total_capacity': 150,
                    'description': desc
                }
            )
            populate_hostel(h, is_female=True)
            girls_hostel_objects.append(h)

        h1 = boys_hostel_objects[0] # BH-1
        h2 = boys_hostel_objects[1] # BH-2
        h3 = girls_hostel_objects[0] # GH-1

        # 5. Core Administrative Accounts
        admin_user, created = User.objects.get_or_create(
            email='admin@lpu.in',
            defaults={
                'role': Role.ADMIN,
                'is_staff': True,
                'is_superuser': True,
            }
        )
        if created:
            admin_user.set_password(password)
            admin_user.save()

        warden_boys, created = User.objects.get_or_create(
            email='warden.boys@lpu.in',
            defaults={
                'role': Role.WARDEN,
                'is_staff': False,
            }
        )
        if created:
            warden_boys.set_password(password)
            warden_boys.save()

        for bh in boys_hostel_objects:
            WardenAssignment.objects.get_or_create(
                user=warden_boys,
                hostel=bh,
                defaults={'can_approve_allocation': True, 'is_active': True}
            )

        warden_girls, created = User.objects.get_or_create(
            email='warden.girls@lpu.in',
            defaults={
                'role': Role.WARDEN,
                'is_staff': False,
            }
        )
        if created:
            warden_girls.set_password(password)
            warden_girls.save()

        for gh in girls_hostel_objects:
            WardenAssignment.objects.get_or_create(
                user=warden_girls,
                hostel=gh,
                defaults={'can_approve_allocation': True, 'is_active': True}
            )

        # 6. Student Accounts & Profiles
        students_data = [
            # Male students
            {
                'email': 'arjun.sharma@lpu.in',
                'id': '12400001',
                'name': 'Arjun Sharma',
                'gender': Gender.MALE,
                'branch': branch_cse,
                'pref': {'sleep': 1, 'clean': 4, 'study': 2, 'noise': 2, 'food': FoodPreference.VEGETARIAN, 'social': 3, 'temp': 3}
            },
            {
                'email': 'rohit.verma@lpu.in',
                'id': '12400002',
                'name': 'Rohit Verma',
                'gender': Gender.MALE,
                'branch': branch_cse,
                'pref': {'sleep': 2, 'clean': 4, 'study': 2, 'noise': 2, 'food': FoodPreference.VEGETARIAN, 'social': 3, 'temp': 3}
            },
            {
                'email': 'vikram.singh@lpu.in',
                'id': '12400003',
                'name': 'Vikram Singh',
                'gender': Gender.MALE,
                'branch': branch_ai,
                'pref': {'sleep': 4, 'clean': 2, 'study': 4, 'noise': 4, 'food': FoodPreference.NON_VEGETARIAN, 'social': 5, 'temp': 5}
            },
            {
                'email': 'aman.gupta@lpu.in',
                'id': '12400004',
                'name': 'Aman Gupta',
                'gender': Gender.MALE,
                'branch': branch_bt,
                'pref': {'sleep': 3, 'clean': 3, 'study': 3, 'noise': 3, 'food': FoodPreference.FLEXIBLE, 'social': 3, 'temp': 3}
            },
            # Female students
            {
                'email': 'priya.patel@lpu.in',
                'id': '12400005',
                'name': 'Priya Patel',
                'gender': Gender.FEMALE,
                'branch': branch_cse,
                'pref': {'sleep': 2, 'clean': 5, 'study': 1, 'noise': 1, 'food': FoodPreference.VEGETARIAN, 'social': 2, 'temp': 3}
            },
            {
                'email': 'ananya.sen@lpu.in',
                'id': '12400006',
                'name': 'Ananya Sen',
                'gender': Gender.FEMALE,
                'branch': branch_ai,
                'pref': {'sleep': 2, 'clean': 5, 'study': 2, 'noise': 1, 'food': FoodPreference.FLEXIBLE, 'social': 2, 'temp': 3}
            },
        ]

        # Registry records without an account yet, so the "claim your account" flow can be tried
        for student_id, name, gender in (
            ('12400101', 'Karan Mehta', Gender.MALE),
            ('12400102', 'Sneha Rao', Gender.FEMALE),
        ):
            StudentRegistry.objects.get_or_create(
                student_id=student_id,
                defaults={
                    'full_name': name,
                    'institutional_email': f"{name.lower().replace(' ', '.')}@lpu.in",
                    'gender': gender,
                    'date_of_birth': datetime.date(2005, 1, 1),
                    'branch': branch_cse,
                    'batch': batch_2025,
                    'enrollment_status': EnrollmentStatus.ACTIVE,
                },
            )

        created_students = []
        for s in students_data:
            reg, _ = StudentRegistry.objects.get_or_create(
                student_id=s['id'],
                defaults={
                    'full_name': s['name'],
                    'institutional_email': s['email'],
                    'gender': s['gender'],
                    'date_of_birth': datetime.date(2004, 1, 1),
                    'branch': s['branch'],
                    'batch': batch_2024,
                    'enrollment_status': EnrollmentStatus.ACTIVE
                }
            )

            u, u_created = User.objects.get_or_create(
                email=s['email'],
                defaults={
                    'role': Role.STUDENT,
                    'student_id_login': s['id']
                }
            )
            if u_created:
                u.set_password(student_password)
                u.save()

            prof, _ = StudentProfile.objects.get_or_create(
                user=u,
                defaults={
                    'registry': reg,
                    'emergency_contact_name': 'Parent / Guardian',
                    'emergency_contact_phone': '+91-9876543210'
                }
            )
            created_students.append(prof)

            # Roommate preferences (Strictly zero smoking)
            p = s['pref']
            RoommatePreference.objects.update_or_create(
                student=prof,
                defaults={
                    'sleeping_schedule': p['sleep'],
                    'cleanliness': p['clean'],
                    'study_habits': p['study'],
                    'noise_tolerance': p['noise'],
                    'food_preference': p['food'],
                    'social_preference': p['social'],
                    'temperature_pref': p['temp']
                }
            )

        # 7. Sample Applications & Allocations
        # Arjun & Rohit apply for BH-1 Room 101
        bh1_room101 = Room.objects.filter(floor__block__hostel=h1, room_number='101').first()
        if bh1_room101:
            arjun = created_students[0]
            rohit = created_students[1]

            # Application for Arjun (Allocated)
            app_arjun, _ = HostelApplication.objects.get_or_create(
                student=arjun, cycle=cycle,
                defaults={'status': ApplicationStatus.ALLOCATED}
            )
            ApplicationChoice.objects.get_or_create(
                application=app_arjun, priority=1,
                defaults={'hostel': h1, 'room': bh1_room101}
            )

            # Bed allocation for Arjun
            bed_a = bh1_room101.beds.filter(bed_identifier='A').first()
            if bed_a:
                bed_a.status = BedStatus.OCCUPIED
                bed_a.save()
                Allocation.objects.get_or_create(
                    bed=bed_a,
                    defaults={
                        'student': arjun,
                        'application': app_arjun,
                        'cycle': cycle,
                        'allocated_by': admin_user,
                        'start_date': datetime.date(2026, 8, 1),
                        'end_date': datetime.date(2027, 5, 31),
                        'is_active': True
                    }
                )

            # Application for Rohit (Approved, awaiting allocation)
            app_rohit, _ = HostelApplication.objects.get_or_create(
                student=rohit, cycle=cycle,
                defaults={'status': ApplicationStatus.APPROVED}
            )
            ApplicationChoice.objects.get_or_create(
                application=app_rohit, priority=1,
                defaults={'hostel': h1, 'room': bh1_room101}
            )

        # Girls application for Priya (Submitted)
        gh1_room = Room.objects.filter(floor__block__hostel=h3).first()
        if gh1_room:
            priya = created_students[4]
            app_priya, _ = HostelApplication.objects.get_or_create(
                student=priya, cycle=cycle,
                defaults={'status': ApplicationStatus.SUBMITTED}
            )
            ApplicationChoice.objects.get_or_create(
                application=app_priya, priority=1,
                defaults={'hostel': h3, 'room': gh1_room}
            )

        # 8. Notifications
        for s in created_students:
            Notification.objects.get_or_create(
                recipient=s.user,
                title="Welcome to LPU Hostel Portal",
                defaults={
                    'message': "Welcome to the accommodation management portal. You can submit lifestyle preferences, explore hostels, and request compatible roommates.",
                    'notification_type': NotificationType.SYSTEM,
                    'is_read': False
                }
            )

        self.stdout.write(self.style.SUCCESS(f"Demo data successfully seeded! Generated {Hostel.objects.count()} hostels, {Room.objects.count()} rooms, {Bed.objects.count()} beds."))
        self.stdout.write(self.style.SUCCESS("Available login accounts" + (f" (Password: {DEMO_PASSWORD}):" if password == DEMO_PASSWORD else " (new ones use your password):")))
        self.stdout.write("  Admin:   admin@lpu.in")
        self.stdout.write("  Warden:  warden.boys@lpu.in, warden.girls@lpu.in")
        self.stdout.write("  Student: arjun.sharma@lpu.in (ID: 12400001)")
        self.stdout.write("           rohit.verma@lpu.in  (ID: 12400002)")
        self.stdout.write("           priya.patel@lpu.in  (ID: 12400005)")
