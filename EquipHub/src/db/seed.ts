import { count, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  activityLogs,
  bookingApprovals,
  bookings,
  categories,
  damageReports,
  equipment,
  equipmentIssues,
  equipmentReturns,
  labSettings,
  notifications,
  profiles,
} from './schema.ts';

let seededChecked = false;

export async function ensureSeeded(): Promise<void> {
  if (seededChecked) return;

  const [{ value: catCount }] = await db.select({ value: count() }).from(categories);
  if (catCount > 0) {
    seededChecked = true;
    return;
  }

  await db.transaction(async (tx) => {
    const [{ value: insideCount }] = await tx.select({ value: count() }).from(categories);
    if (insideCount > 0) return;

    await tx
      .insert(labSettings)
      .values({
        id: 1,
        labName: 'Central Engineering & Media Laboratory',
        labCode: 'LAB-01',
        location: 'Block C, Level 2 — Faculty of Engineering',
        operatingHours: '08:00 AM – 06:00 PM (Mon–Sat)',
        maxBookingHours: 72,
        overdueGraceMinutes: 15,
      })
      .onConflictDoNothing();

    const [adminProfile] = await tx
      .insert(profiles)
      .values({
        fullName: 'Kokila Dilshan',
        email: 'kokiladilshan.00@gmail.com',
        registrationNo: 'ADM/LAB/001',
        department: 'Laboratory Operations & Computing',
        phone: '+94 77 240 1100',
        role: 'admin',
        accountStatus: 'active',
      })
      .onConflictDoUpdate({
        target: profiles.email,
        set: { role: 'admin', accountStatus: 'active' },
      })
      .returning();

    const [lecturerProfile] = await tx
      .insert(profiles)
      .values({
        fullName: 'Dr. Nimali Perera',
        email: 'nimali.perera@university.edu',
        registrationNo: 'LEC/EE/014',
        department: 'Electrical & Electronic Engineering',
        phone: '+94 71 455 8821',
        role: 'lecturer',
        accountStatus: 'active',
      })
      .onConflictDoNothing()
      .returning();

    const [studentOne] = await tx
      .insert(profiles)
      .values({
        fullName: 'Kavindu Jayasinghe',
        email: 'kavindu.j@student.university.edu',
        registrationNo: 'ENG/2023/0412',
        department: 'Computer Engineering',
        phone: '+94 76 892 3310',
        role: 'student',
        accountStatus: 'active',
      })
      .onConflictDoNothing()
      .returning();

    const [studentTwo] = await tx
      .insert(profiles)
      .values({
        fullName: 'Tharushi Fernando',
        email: 'tharushi.f@student.university.edu',
        registrationNo: 'MED/2024/0189',
        department: 'Digital Media & Communications',
        phone: '+94 77 319 4402',
        role: 'student',
        accountStatus: 'active',
      })
      .onConflictDoNothing()
      .returning();

    const resolvedLecturer =
      lecturerProfile ??
      (await tx.select().from(profiles).where(eq(profiles.email, 'nimali.perera@university.edu')))[0];
    const resolvedStudentOne =
      studentOne ??
      (await tx.select().from(profiles).where(eq(profiles.email, 'kavindu.j@student.university.edu')))[0];
    const resolvedStudentTwo =
      studentTwo ??
      (await tx.select().from(profiles).where(eq(profiles.email, 'tharushi.f@student.university.edu')))[0];

    const insertedCategories = await tx
      .insert(categories)
      .values([
        {
          categoryName: 'Workstations & Laptops',
          description: 'High-memory engineering laptops for CAD, embedded toolchains, and simulation.',
        },
        {
          categoryName: 'Oscilloscopes & Test Gear',
          description: 'Digital storage oscilloscopes, bench power supplies, and signal analyzers.',
        },
        {
          categoryName: 'Cameras & Media Gear',
          description: 'Cinema cameras, prime optics, and field recording kits for studio labs.',
        },
        {
          categoryName: 'Networking Hardware',
          description: 'Managed Layer-3 switches, SFP fiber transceivers, and routing testbeds.',
        },
        {
          categoryName: 'Projectors & AV Systems',
          description: '4K laser projectors and portable presentation systems for seminar rooms.',
        },
      ])
      .returning();

    const catByName = new Map(insertedCategories.map((c) => [c.categoryName, c.id]));

    const insertedEquipment = await tx
      .insert(equipment)
      .values([
        {
          categoryId: catByName.get('Workstations & Laptops')!,
          equipmentName: 'Precision Mobile Workstation 16',
          assetCode: 'LAB001',
          brand: 'Dell',
          model: 'Precision 5680',
          description: 'Intel Core i9, 64GB RAM, NVIDIA RTX 3500 Ada, calibrated for SolidWorks and MATLAB simulations.',
          imageUrl: '/src/assets/images/equip_laptop_workstation_1797266627007.jpg',
          condition: 'excellent',
          availabilityStatus: 'available',
          location: 'Cabinet A · Bay 01',
        },
        {
          categoryId: catByName.get('Workstations & Laptops')!,
          equipmentName: 'Engineering CAD Laptop Pro',
          assetCode: 'LAB002',
          brand: 'Lenovo',
          model: 'ThinkPad P1 Gen 6',
          description: '32GB ECC memory workstation configured with KiCad, Vivado, and ROS2 development suites.',
          imageUrl: '/src/assets/images/equip_laptop_workstation_1797266627007.jpg',
          condition: 'good',
          availabilityStatus: 'issued',
          location: 'Cabinet A · Bay 02',
        },
        {
          categoryId: catByName.get('Oscilloscopes & Test Gear')!,
          equipmentName: '4-Channel Digital Oscilloscope',
          assetCode: 'LAB003',
          brand: 'Rigol',
          model: 'DS7024 200MHz',
          description: '4-channel 200MHz 4GSa/s mixed-signal oscilloscope with 4 passive probes and SPI/I2C decoding.',
          imageUrl: '/src/assets/images/equip_oscilloscope_bench_1797266625087.jpg',
          condition: 'excellent',
          availabilityStatus: 'available',
          location: 'Bench B · Station 04',
        },
        {
          categoryId: catByName.get('Cameras & Media Gear')!,
          equipmentName: 'Cinema Mirrorless Camera Kit',
          assetCode: 'LAB004',
          brand: 'Sony',
          model: 'FX3 + 24mm f/1.4 GM',
          description: 'Full-frame 4K120 production camera rig with XLR top handle, field monitor, and dual CFexpress media.',
          imageUrl: '/src/assets/images/equip_cinema_camera_1797266626515.jpg',
          condition: 'excellent',
          availabilityStatus: 'available',
          location: 'Media Vault · Shelf C1',
        },
        {
          categoryId: catByName.get('Networking Hardware')!,
          equipmentName: 'Managed L3 Fiber Gigabit Switch',
          assetCode: 'LAB005',
          brand: 'Cisco',
          model: 'Catalyst 9200CX-8P',
          description: '8-port PoE+ managed switch with dual 10G SFP+ uplinks and VLAN lab patch kit.',
          imageUrl: '/src/assets/images/equip_network_rack_1797266626988.jpg',
          condition: 'good',
          availabilityStatus: 'issued',
          location: 'Rack D · Unit 03',
        },
        {
          categoryId: catByName.get('Projectors & AV Systems')!,
          equipmentName: '4K Laser Seminar Projector',
          assetCode: 'LAB006',
          brand: 'Epson',
          model: 'EB-L630SU',
          description: '6,000-lumen short-throw laser projector with dual HDMI, HDBaseT, and carrying case.',
          imageUrl: '/src/assets/images/equip_laser_projector_1797266626472.jpg',
          condition: 'damaged',
          availabilityStatus: 'maintenance',
          location: 'Service Bay · Bench 01',
        },
      ])
      .returning();

    const equipByCode = new Map(insertedEquipment.map((e) => [e.assetCode, e]));
    const now = new Date();
    const hoursFromNow = (h: number) => new Date(now.getTime() + h * 3600 * 1000);

    const [overdueBooking, activeBooking, pendingBookingA, pendingBookingB, completedBooking] = await tx
      .insert(bookings)
      .values([
        {
          userId: resolvedStudentOne.id,
          equipmentId: equipByCode.get('LAB002')!.id,
          startDatetime: hoursFromNow(-26),
          endDatetime: hoursFromNow(-3),
          purpose: 'Embedded FPGA synthesis and timing verification for EE402 final project.',
          status: 'issued',
        },
        {
          userId: resolvedLecturer.id,
          equipmentId: equipByCode.get('LAB005')!.id,
          startDatetime: hoursFromNow(-2),
          endDatetime: hoursFromNow(5),
          purpose: 'CS310 Enterprise Routing & VLAN segmentation live lab demonstration.',
          status: 'issued',
        },
        {
          userId: resolvedStudentTwo.id,
          equipmentId: equipByCode.get('LAB001')!.id,
          startDatetime: hoursFromNow(18),
          endDatetime: hoursFromNow(24),
          purpose: '3D finite-element thermal modeling and CAD rendering.',
          status: 'pending',
        },
        {
          userId: resolvedStudentOne.id,
          equipmentId: equipByCode.get('LAB003')!.id,
          startDatetime: hoursFromNow(20),
          endDatetime: hoursFromNow(23),
          purpose: 'Buck-boost converter PWM ripple measurement.',
          status: 'pending',
        },
        {
          userId: resolvedStudentTwo.id,
          equipmentId: equipByCode.get('LAB004')!.id,
          startDatetime: hoursFromNow(-72),
          endDatetime: hoursFromNow(-66),
          purpose: 'Departmental robotics showcase documentary capture.',
          status: 'completed',
        },
      ])
      .returning();

    await tx.insert(bookingApprovals).values([
      {
        bookingId: overdueBooking.id,
        adminId: adminProfile.id,
        decision: 'approved',
        remarks: 'Approved for EE402 bench verification.',
      },
      {
        bookingId: activeBooking.id,
        adminId: adminProfile.id,
        decision: 'approved',
        remarks: 'Priority lecture allocation confirmed.',
      },
      {
        bookingId: completedBooking.id,
        adminId: adminProfile.id,
        decision: 'approved',
        remarks: 'Media kit cleared for department showcase.',
      },
    ]);

    const [issueOne, issueTwo, issueCompleted] = await tx
      .insert(equipmentIssues)
      .values([
        {
          bookingId: overdueBooking.id,
          issuedBy: adminProfile.id,
          issuedAt: hoursFromNow(-25.5),
          conditionBefore: 'good',
          remarks: 'Issued with 130W USB-C power adapter and protective sleeve.',
        },
        {
          bookingId: activeBooking.id,
          issuedBy: adminProfile.id,
          issuedAt: hoursFromNow(-1.5),
          conditionBefore: 'good',
          remarks: 'Issued with 2 SFP+ LC fiber modules and console cable.',
        },
        {
          bookingId: completedBooking.id,
          issuedBy: adminProfile.id,
          issuedAt: hoursFromNow(-71.5),
          conditionBefore: 'excellent',
          remarks: 'Verified sensor cleanliness and 2 charged NP-FZ100 batteries.',
        },
      ])
      .returning();

    await tx.insert(equipmentReturns).values({
      issueId: issueCompleted.id,
      receivedBy: adminProfile.id,
      returnedAt: hoursFromNow(-65.5),
      conditionAfter: 'excellent',
      remarks: 'All accessories accounted for. Returned clean.',
    });

    await tx.insert(damageReports).values({
      equipmentId: equipByCode.get('LAB006')!.id,
      bookingId: null,
      reportedBy: adminProfile.id,
      damageDescription: 'HDMI Input 1 port intermittent signal drop and cooling fan rattle during startup self-test.',
      severity: 'medium',
      repairStatus: 'in_repair',
    });

    await tx.insert(notifications).values([
      {
        userId: resolvedStudentOne.id,
        title: 'Equipment Return Overdue',
        message: 'Engineering CAD Laptop Pro (LAB002) was due back 3 hours ago. Please return it to LAB-01 immediately.',
        notificationType: 'overdue',
        isRead: false,
      },
      {
        userId: resolvedLecturer.id,
        title: 'Equipment Issued',
        message: 'Managed L3 Fiber Gigabit Switch (LAB005) has been checked out for your CS310 session.',
        notificationType: 'issued',
        isRead: true,
      },
      {
        userId: adminProfile.id,
        title: '2 Pending Booking Requests',
        message: 'New reservation requests for Precision Mobile Workstation 16 and 4-Channel Digital Oscilloscope await review.',
        notificationType: 'booking_request',
        isRead: false,
      },
    ]);

    await tx.insert(activityLogs).values([
      {
        userId: adminProfile.id,
        action: 'SYSTEM_INITIALIZED',
        description: 'Initialized Central Engineering & Media Laboratory inventory and baseline records.',
      },
      {
        userId: adminProfile.id,
        action: 'EQUIPMENT_ISSUED',
        description: 'Issued LAB002 (Engineering CAD Laptop Pro) to Kavindu Jayasinghe.',
      },
      {
        userId: adminProfile.id,
        action: 'DAMAGE_REPORTED',
        description: 'Logged medium-severity repair ticket for LAB006 (4K Laser Seminar Projector).',
      },
    ]);

    void issueOne;
    void issueTwo;
  });

  seededChecked = true;
}
