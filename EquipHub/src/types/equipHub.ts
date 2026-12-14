export type UserRole = 'student' | 'lecturer' | 'admin';
export type AccountStatus = 'active' | 'inactive';
export type EquipmentCondition = 'excellent' | 'good' | 'fair' | 'damaged';
export type EquipmentStatus = 'available' | 'issued' | 'maintenance' | 'damaged' | 'archived';
export type BookingStatus = 'pending' | 'approved' | 'rejected' | 'issued' | 'completed' | 'cancelled';
export type DamageSeverity = 'low' | 'medium' | 'high' | 'critical';
export type RepairStatus = 'reported' | 'in_repair' | 'resolved' | 'written_off';

export interface Profile {
  id: string;
  firebaseUid: string | null;
  fullName: string;
  email: string;
  registrationNo: string;
  department: string;
  phone: string;
  role: UserRole;
  accountStatus: AccountStatus;
  createdAt: string;
}

export interface Category {
  id: string;
  categoryName: string;
  description: string;
  createdAt: string;
  equipmentCount?: number;
}

export interface EquipmentItem {
  id: string;
  categoryId: string;
  categoryName: string;
  equipmentName: string;
  assetCode: string;
  brand: string;
  model: string;
  description: string;
  imageUrl: string;
  condition: EquipmentCondition;
  availabilityStatus: EquipmentStatus;
  location: string;
  createdAt: string;
  updatedAt: string;
}

export interface BookingRecord {
  id: string;
  userId: string;
  equipmentId: string;
  startDatetime: string;
  endDatetime: string;
  purpose: string;
  status: BookingStatus;
  requestedAt: string;
  updatedAt: string;
  equipmentName: string;
  assetCode: string;
  equipmentImage: string;
  equipmentStatus: EquipmentStatus;
  categoryName: string;
  requesterName: string;
  requesterEmail: string;
  requesterRegNo: string;
  requesterDepartment: string;
  requesterRole: UserRole;
  issueId: string | null;
  issuedAt: string | null;
  conditionBefore: string | null;
  returnedAt: string | null;
  conditionAfter: string | null;
  approval: {
    decision: 'approved' | 'rejected';
    remarks: string;
    decidedAt: string;
  } | null;
  isOverdue: boolean;
}

export interface CalendarEvent {
  id: string;
  equipmentId: string;
  equipmentName: string;
  assetCode: string;
  startDatetime: string;
  endDatetime: string;
  status: BookingStatus;
  isMine: boolean;
  requesterLabel: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  message: string;
  notificationType: string;
  isRead: boolean;
  createdAt: string;
}

export interface DamageReportItem {
  id: string;
  equipmentId: string;
  bookingId: string | null;
  reportedBy: string;
  damageDescription: string;
  severity: DamageSeverity;
  repairStatus: RepairStatus;
  reportedAt: string;
  equipmentName: string;
  assetCode: string;
  equipmentStatus: EquipmentStatus;
  reportedByName: string;
}

export interface ActivityLogItem {
  id: string;
  action: string;
  description: string;
  createdAt: string;
  actorName: string | null;
  actorEmail: string | null;
  actorRole: string | null;
}

export interface LabSettings {
  id: number;
  labName: string;
  labCode: string;
  location: string;
  operatingHours: string;
  maxBookingHours: number;
  overdueGraceMinutes: number;
  updatedAt: string;
}
