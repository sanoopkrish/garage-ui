// Auto-generated from backend enums
// Source: src/shared/enums/booking.enum.ts
// Generated at: 2026-12-02T14:48:43.719Z
// DO NOT EDIT MANUALLY - This file is auto-generated

export enum BookingStatus {
  NEW = 'new',
  OFFERED = 'offered',
  CONVERTED = 'converted',
  DECLINED = 'declined',
  CANCELLED = 'cancelled',
}

export const BookingStatusLabels: Record<BookingStatus, string> = {
  [BookingStatus.NEW]: 'New',
  [BookingStatus.OFFERED]: 'Dates offered',
  [BookingStatus.CONVERTED]: 'Booked',
  [BookingStatus.DECLINED]: 'Declined',
  [BookingStatus.CANCELLED]: 'Cancelled',
};

export const BookingStatusValues = Object.values(BookingStatus);

export enum DamageType {
  SCRATCH = 'scratch',
  DENT = 'dent',
  CRACK = 'crack',
  PAINT = 'paint',
  MISSING = 'missing',
  OTHER = 'other',
}

export const DamageTypeLabels: Record<DamageType, string> = {
  [DamageType.SCRATCH]: 'Scratch',
  [DamageType.DENT]: 'Dent',
  [DamageType.CRACK]: 'Crack / chip',
  [DamageType.PAINT]: 'Paint damage',
  [DamageType.MISSING]: 'Missing / broken part',
  [DamageType.OTHER]: 'Other',
};

export const DamageTypeValues = Object.values(DamageType);

export enum DamageZone {
  BONNET = 'bonnet',
  ROOF = 'roof',
  BOOT = 'boot',
  WINDSCREEN = 'windscreen',
  REAR_SCREEN = 'rear_screen',
  FRONT_BUMPER = 'front_bumper',
  REAR_BUMPER = 'rear_bumper',
  FRONT_GRILLE = 'front_grille',
  FRONT_LEFT_WING = 'front_left_wing',
  FRONT_RIGHT_WING = 'front_right_wing',
  REAR_LEFT_WING = 'rear_left_wing',
  REAR_RIGHT_WING = 'rear_right_wing',
  FRONT_LEFT_DOOR = 'front_left_door',
  FRONT_RIGHT_DOOR = 'front_right_door',
  REAR_LEFT_DOOR = 'rear_left_door',
  REAR_RIGHT_DOOR = 'rear_right_door',
  LEFT_SILL = 'left_sill',
  RIGHT_SILL = 'right_sill',
  LEFT_MIRROR = 'left_mirror',
  RIGHT_MIRROR = 'right_mirror',
  FRONT_LEFT_LIGHT = 'front_left_light',
  FRONT_RIGHT_LIGHT = 'front_right_light',
  REAR_LEFT_LIGHT = 'rear_left_light',
  REAR_RIGHT_LIGHT = 'rear_right_light',
  FRONT_LEFT_WHEEL = 'front_left_wheel',
  FRONT_RIGHT_WHEEL = 'front_right_wheel',
  REAR_LEFT_WHEEL = 'rear_left_wheel',
  REAR_RIGHT_WHEEL = 'rear_right_wheel',
  UNDERSIDE = 'underside',
  INTERIOR = 'interior',
}

export const DamageZoneLabels: Record<DamageZone, string> = {
  [DamageZone.BONNET]: 'Bonnet',
  [DamageZone.ROOF]: 'Roof',
  [DamageZone.BOOT]: 'Boot / tailgate',
  [DamageZone.WINDSCREEN]: 'Windscreen',
  [DamageZone.REAR_SCREEN]: 'Rear screen',
  [DamageZone.FRONT_BUMPER]: 'Front bumper',
  [DamageZone.REAR_BUMPER]: 'Rear bumper',
  [DamageZone.FRONT_GRILLE]: 'Front grille',
  [DamageZone.FRONT_LEFT_WING]: 'Front left wing',
  [DamageZone.FRONT_RIGHT_WING]: 'Front right wing',
  [DamageZone.REAR_LEFT_WING]: 'Rear left wing',
  [DamageZone.REAR_RIGHT_WING]: 'Rear right wing',
  [DamageZone.FRONT_LEFT_DOOR]: 'Front left door',
  [DamageZone.FRONT_RIGHT_DOOR]: 'Front right door',
  [DamageZone.REAR_LEFT_DOOR]: 'Rear left door',
  [DamageZone.REAR_RIGHT_DOOR]: 'Rear right door',
  [DamageZone.LEFT_SILL]: 'Left sill',
  [DamageZone.RIGHT_SILL]: 'Right sill',
  [DamageZone.LEFT_MIRROR]: 'Left mirror',
  [DamageZone.RIGHT_MIRROR]: 'Right mirror',
  [DamageZone.FRONT_LEFT_LIGHT]: 'Front left light',
  [DamageZone.FRONT_RIGHT_LIGHT]: 'Front right light',
  [DamageZone.REAR_LEFT_LIGHT]: 'Rear left light',
  [DamageZone.REAR_RIGHT_LIGHT]: 'Rear right light',
  [DamageZone.FRONT_LEFT_WHEEL]: 'Front left wheel',
  [DamageZone.FRONT_RIGHT_WHEEL]: 'Front right wheel',
  [DamageZone.REAR_LEFT_WHEEL]: 'Rear left wheel',
  [DamageZone.REAR_RIGHT_WHEEL]: 'Rear right wheel',
  [DamageZone.UNDERSIDE]: 'Underside',
  [DamageZone.INTERIOR]: 'Interior',
};

export const DamageZoneValues = Object.values(DamageZone);

export enum VehicleClass {
  CAR = 'car',
  VAN = 'van',
  COACH = 'coach',
}

export const VehicleClassLabels: Record<VehicleClass, string> = {
  [VehicleClass.CAR]: 'car',
  [VehicleClass.VAN]: 'van',
  [VehicleClass.COACH]: 'coach',
};

export const VehicleClassValues = Object.values(VehicleClass);

