import {
    Baby, Bike, BrickWall, Building2, Bus, Car, Cctv, Check, CircleParking, Coffee, Construction, DoorOpen,
    Droplets, Dumbbell, Fence, Flame, Flower2, Footprints, Fuel, Gamepad2, GraduationCap, HeartPulse, Hospital,
    Landmark, Lightbulb, MoonStar, Plug, Recycle, Route, School, Shield, ShieldCheck, ShoppingCart, Siren,
    Sprout, Store, Sun, TreePine, Trees, Users, Utensils, Waves, Wifi, Zap, type LucideIcon,
} from 'lucide-react';

/**
 * Icons staff can pick for an amenity. The key is what the database stores
 * (server: Amenity.icon), so keep keys stable once used.
 */
export const AMENITY_ICONS: Record<string, LucideIcon> = {
    route: Route, 'shield-check': ShieldCheck, trees: Trees, cctv: Cctv, 'moon-star': MoonStar, school: School,
    store: Store, droplets: Droplets, lightbulb: Lightbulb, users: Users, 'door-open': DoorOpen, waves: Waves,
    'brick-wall': BrickWall, sprout: Sprout, 'tree-pine': TreePine, 'flower-2': Flower2, footprints: Footprints,
    dumbbell: Dumbbell, bike: Bike, baby: Baby, 'gamepad-2': Gamepad2, hospital: Hospital, 'heart-pulse': HeartPulse,
    'graduation-cap': GraduationCap, 'shopping-cart': ShoppingCart, utensils: Utensils, coffee: Coffee,
    zap: Zap, plug: Plug, flame: Flame, fuel: Fuel, sun: Sun, wifi: Wifi, recycle: Recycle,
    car: Car, 'circle-parking': CircleParking, bus: Bus, fence: Fence, shield: Shield, siren: Siren,
    landmark: Landmark, 'building-2': Building2, construction: Construction, check: Check,
};

export const amenityIcon = (key: string): LucideIcon => AMENITY_ICONS[key] ?? Check;
