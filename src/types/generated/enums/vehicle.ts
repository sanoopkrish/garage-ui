// Auto-generated from backend enums
// Source: src/shared/enums/vehicle.enum.ts
// Generated at: 2026-12-02T15:44:48.277Z
// DO NOT EDIT MANUALLY - This file is auto-generated

export enum FuelType {
  PETROL = 'petrol',
  DIESEL = 'diesel',
  HYBRID = 'hybrid',
  PLUGIN_HYBRID = 'plugin_hybrid',
  ELECTRIC = 'electric',
  OTHER = 'other',
}

export const FuelTypeLabels: Record<FuelType, string> = {
  [FuelType.PETROL]: 'petrol',
  [FuelType.DIESEL]: 'diesel',
  [FuelType.HYBRID]: 'hybrid',
  [FuelType.PLUGIN_HYBRID]: 'plugin_hybrid',
  [FuelType.ELECTRIC]: 'electric',
  [FuelType.OTHER]: 'other',
};

export const FuelTypeValues = Object.values(FuelType);

export enum VehicleBodyType {
  CAR = 'car',
  SUV = 'suv',
  VAN = 'van',
  PICKUP = 'pickup',
  MOTORCYCLE = 'motorcycle',
  COACH = 'coach',
  TRUCK = 'truck',
  OTHER = 'other',
}

export const VehicleBodyTypeLabels: Record<VehicleBodyType, string> = {
  [VehicleBodyType.CAR]: 'Car',
  [VehicleBodyType.SUV]: 'SUV / 4x4',
  [VehicleBodyType.VAN]: 'Van',
  [VehicleBodyType.PICKUP]: 'Pickup',
  [VehicleBodyType.MOTORCYCLE]: 'Motorcycle',
  [VehicleBodyType.COACH]: 'Coach / bus',
  [VehicleBodyType.TRUCK]: 'Truck / HGV',
  [VehicleBodyType.OTHER]: 'Other',
};

export const VehicleBodyTypeValues = Object.values(VehicleBodyType);

