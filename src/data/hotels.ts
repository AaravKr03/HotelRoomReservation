export interface RatePlan {
  id: string;
  code: string;
  name: string;
  tagline: string;
  priceMultiplier: number;
  isRefundable: boolean;
  cancellationPolicy: string;
  mealPlan: string;
  paymentTiming: "PREPAY" | "PAY_AT_HOTEL";
}

export interface RoomHighlight {
  id: string;
  title: string;
  description: string;
  icon: "sparkles" | "mapPin" | "sun" | "waves" | "coffee" | "shield";
}

export interface AmenityItem {
  id: string;
  label: string;
  category: "Wellness" | "Room" | "Dining" | "Service";
  icon: string;
}

export interface ItineraryStop {
  day: number;
  title: string;
  subtitle: string;
  tags: string[];
  images: string[];
}

export interface HotelRoom {
  id: string;
  slug: string;
  name: string;
  propertyName: string;
  location: string;
  country: string;
  region: "Europe" | "Asia" | "Americas";
  category: "Cliffside" | "Suites" | "Villas" | "Cabins" | "Boutique";
  climateOptions: ("AC" | "NON_AC")[];
  nonAcDiscountMinor: number; // savings per night for Non-AC natural breeze option
  distanceLabel: string;
  rating: number;
  reviewCount: number;
  baseNightlyMinor: number; // cents
  taxRate: number; // e.g. 0.12
  cityFeePerNightMinor: number;
  maxAdults: number;
  maxChildren: number;
  sizeSqm: number;
  bedConfig: string;
  checkInTime: string;
  checkOutTime: string;
  totalAllotment: number;
  description: string;
  coordinates: { lat: number; lng: number };
  heroImage: string;
  gallery: string[];
  highlights: RoomHighlight[];
  amenities: AmenityItem[];
  ratePlans: RatePlan[];
  itinerary: ItineraryStop[];
  isFeatured?: boolean;
}

export interface DestinationStory {
  id: string;
  name: string;
  region: string;
  image: string;
  propertyCount: number;
}

export const DESTINATION_STORIES: DestinationStory[] = [
  {
    id: "santorini",
    name: "Santorini",
    region: "Greece",
    image: "https://images.unsplash.com/photo-1570077188670-e3a8d69ac5ff?auto=format&fit=crop&w=400&q=80",
    propertyCount: 14,
  },
  {
    id: "kyoto",
    name: "Kyoto",
    region: "Japan",
    image: "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=400&q=80",
    propertyCount: 19,
  },
  {
    id: "paris",
    name: "Paris",
    region: "France",
    image: "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=400&q=80",
    propertyCount: 27,
  },
  {
    id: "bali",
    name: "Bali",
    region: "Indonesia",
    image: "https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=400&q=80",
    propertyCount: 22,
  },
  {
    id: "alps",
    name: "Zermatt",
    region: "Switzerland",
    image: "https://images.unsplash.com/photo-1531366936337-7c912a4589a7?auto=format&fit=crop&w=400&q=80",
    propertyCount: 11,
  },
];

export const STANDARD_RATE_PLANS: RatePlan[] = [
  {
    id: "flex",
    code: "FLEX_STD",
    name: "Standard Flexible",
    tagline: "Free cancellation up to 24h before check-in",
    priceMultiplier: 1,
    isRefundable: true,
    cancellationPolicy: "Full refund if cancelled at least 24 hours prior to 3:00 PM check-in.",
    mealPlan: "Room Only",
    paymentTiming: "PREPAY",
  },
  {
    id: "saver",
    code: "NON_REF_15",
    name: "Advance Saver (-15%)",
    tagline: "Best rate • Non-refundable instant confirmation",
    priceMultiplier: 0.85,
    isRefundable: false,
    cancellationPolicy: "Non-refundable rate. Changes or cancellations incur 100% charge.",
    mealPlan: "Room Only",
    paymentTiming: "PREPAY",
  },
  {
    id: "breakfast",
    code: "BB_DELUXE",
    name: "Bed & Artisan Breakfast",
    tagline: "Daily chef breakfast for 2 + late checkout (1 PM)",
    priceMultiplier: 1.14,
    isRefundable: true,
    cancellationPolicy: "Free cancellation until 48 hours before arrival.",
    mealPlan: "Breakfast Included",
    paymentTiming: "PREPAY",
  },
];

export const HOTEL_ROOMS: HotelRoom[] = [
  {
    id: "room-santorini-cliff",
    slug: "azure-caldera-cliff-suite",
    name: "Azure Caldera Cliff Suite",
    propertyName: "Cliff Front Pandawa & Caldera",
    location: "Oia, Santorini",
    country: "Greece",
    region: "Europe",
    category: "Cliffside",
    climateOptions: ["AC", "NON_AC"],
    nonAcDiscountMinor: 2500,
    distanceLabel: "180 meters from Caldera Rim",
    rating: 4.9,
    reviewCount: 455,
    baseNightlyMinor: 24000,
    taxRate: 0.13,
    cityFeePerNightMinor: 1500,
    maxAdults: 3,
    maxChildren: 1,
    sizeSqm: 68,
    bedConfig: "1 King Canopy Bed",
    checkInTime: "15:00",
    checkOutTime: "11:00",
    totalAllotment: 4,
    description:
      "Carved into the sunlit volcanic cliffs of Oia, this cave-inspired suite opens onto a private heated plunge terrace overlooking the Aegean Sea. Designed with hand-troweled lime plaster, linen drapery, and acoustic serenity.",
    coordinates: { lat: 36.4618, lng: 25.3753 },
    heroImage:
      "https://images.unsplash.com/photo-1613395877344-13d4a8e0d49e?auto=format&fit=crop&w=1200&q=85",
    gallery: [
      "https://images.unsplash.com/photo-1613395877344-13d4a8e0d49e?auto=format&fit=crop&w=1200&q=85",
      "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1200&q=85",
      "https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=1200&q=85",
      "https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1200&q=85",
    ],
    highlights: [
      {
        id: "h1",
        title: "Top location",
        description: "Direct sunset Caldera terrace with zero street noise.",
        icon: "mapPin",
      },
      {
        id: "h2",
        title: "Heated Plunge Pool",
        description: "Private 29°C mineral infinity plunge pool.",
        icon: "waves",
      },
      {
        id: "h3",
        title: "Floating Breakfast",
        description: "Fresh Greek pastries & espresso served on terrace.",
        icon: "coffee",
      },
    ],
    amenities: [
      { id: "a1", label: "Private Heated Plunge Pool", category: "Wellness", icon: "Waves" },
      { id: "a2", label: "High-Speed Fiber Wi-Fi", category: "Room", icon: "Wifi" },
      { id: "a3", label: "Sunset Caldera Balcony", category: "Room", icon: "Sun" },
      { id: "a4", label: "24/7 Concierge & Porter", category: "Service", icon: "Bell" },
      { id: "a5", label: "Artisan Greek Breakfast", category: "Dining", icon: "Coffee" },
      { id: "a6", label: "Rain Shower & Aesop Bath", category: "Wellness", icon: "Sparkles" },
      { id: "a7", label: "Airport Private Transfer", category: "Service", icon: "Car" },
      { id: "a8", label: "Smart Climate & Blackout", category: "Room", icon: "Wind" },
      { id: "a9", label: "In-Suite Espresso Bar", category: "Dining", icon: "CupSoda" },
      { id: "a10", label: "Keyless Mobile Check-In", category: "Service", icon: "Smartphone" },
    ],
    ratePlans: STANDARD_RATE_PLANS,
    itinerary: [
      {
        day: 1,
        title: "Arrival & Caldera Sunset",
        subtitle: "Express suite check-in, chilled Assyrtiko welcome & cliffside terrace dip.",
        tags: ["Check-in 3 PM", "Sunset View"],
        images: [
          "https://images.unsplash.com/photo-1613395877344-13d4a8e0d49e?auto=format&fit=crop&w=600&q=80",
          "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=600&q=80",
        ],
      },
      {
        day: 2,
        title: "Oia Coastal Walk & Spa",
        subtitle: "Terrace breakfast at 8:30 AM followed by Ammoudi Bay coastal stroll.",
        tags: ["Breakfast", "Wellness"],
        images: [
          "https://images.unsplash.com/photo-1570077188670-e3a8d69ac5ff?auto=format&fit=crop&w=600&q=80",
          "https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=600&q=80",
        ],
      },
    ],
    isFeatured: true,
  },
  {
    id: "room-kyoto-ryokan",
    slug: "kamo-hinoki-onsen-suite",
    name: "Kamo Hinoki Onsen Suite",
    propertyName: "Aman Kyoto Pavilion",
    location: "Higashiyama, Kyoto",
    country: "Japan",
    region: "Asia",
    category: "Suites",
    climateOptions: ["AC", "NON_AC"],
    nonAcDiscountMinor: 2000,
    distanceLabel: "400 meters from Kiyomizu Path",
    rating: 4.8,
    reviewCount: 312,
    baseNightlyMinor: 19900,
    taxRate: 0.1,
    cityFeePerNightMinor: 1000,
    maxAdults: 2,
    maxChildren: 1,
    sizeSqm: 54,
    bedConfig: "1 Low Platform King / Tatami",
    checkInTime: "15:00",
    checkOutTime: "11:00",
    totalAllotment: 5,
    description:
      "Fragrant cypress woodwork meets quiet moss-garden vistas. Unwind in your private Hinoki cedar soaking tub fed by mineral spring water, steps away from historic tea houses and temple lanes.",
    coordinates: { lat: 35.0037, lng: 135.7785 },
    heroImage:
      "https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=1200&q=85",
    gallery: [
      "https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=1200&q=85",
      "https://images.unsplash.com/photo-1618773928121-c32242e63f39?auto=format&fit=crop&w=1200&q=85",
      "https://images.unsplash.com/photo-1578683010236-d716f9a3f461?auto=format&fit=crop&w=1200&q=85",
      "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=1200&q=85",
    ],
    highlights: [
      {
        id: "k1",
        title: "Private Hinoki Bath",
        description: "Aromatic Japanese cypress soaking tub overlooking bamboo.",
        icon: "sparkles",
      },
      {
        id: "k2",
        title: "Historic District",
        description: "6-minute morning walk to quiet temple avenues.",
        icon: "mapPin",
      },
      {
        id: "k3",
        title: "Matcha Tea Ritual",
        description: "Complimentary ceremonial matcha service on arrival.",
        icon: "coffee",
      },
    ],
    amenities: [
      { id: "ka1", label: "Private Hinoki Cedar Bath", category: "Wellness", icon: "Sparkles" },
      { id: "ka2", label: "Moss Garden Terrace", category: "Room", icon: "Sun" },
      { id: "ka3", label: "Kaiseki Room Dining", category: "Dining", icon: "Utensils" },
      { id: "ka4", label: "Gigabit Wi-Fi", category: "Room", icon: "Wifi" },
      { id: "ka5", label: "Yukata Robes & Slippers", category: "Room", icon: "Shirt" },
      { id: "ka6", label: "24h Concierge", category: "Service", icon: "Bell" },
      { id: "ka7", label: "Heated Tatami Flooring", category: "Room", icon: "Flame" },
      { id: "ka8", label: "Kyoto Station Transfer", category: "Service", icon: "Car" },
    ],
    ratePlans: STANDARD_RATE_PLANS,
    itinerary: [
      {
        day: 1,
        title: "Matcha Check-in & Onsen",
        subtitle: "Private cedar bath soak followed by lantern walk in Gion.",
        tags: ["Culture", "Wellness"],
        images: [
          "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=600&q=80",
          "https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=600&q=80",
        ],
      },
      {
        day: 2,
        title: "Early Temple Gardens",
        subtitle: "Visit Senso & Kiyomizu paths before 8:30 AM for peaceful photos.",
        tags: ["Sightseeing", "Dining"],
        images: [
          "https://images.unsplash.com/photo-1618773928121-c32242e63f39?auto=format&fit=crop&w=600&q=80",
          "https://images.unsplash.com/photo-1578683010236-d716f9a3f461?auto=format&fit=crop&w=600&q=80",
        ],
      },
    ],
    isFeatured: true,
  },
  {
    id: "room-andes-palace",
    slug: "andes-palace-canopy-villa",
    name: "Andes Palace Canopy Villa",
    propertyName: "Andes Palace Sanctuary",
    location: "Sacred Valley, Peru",
    country: "Peru",
    region: "Americas",
    category: "Villas",
    climateOptions: ["AC", "NON_AC"],
    nonAcDiscountMinor: 2000,
    distanceLabel: "180 miles from Cusco Highlands",
    rating: 4.9,
    reviewCount: 218,
    baseNightlyMinor: 23000,
    taxRate: 0.1,
    cityFeePerNightMinor: 1200,
    maxAdults: 4,
    maxChildren: 2,
    sizeSqm: 76,
    bedConfig: "1 King + 1 Daybed",
    checkInTime: "14:00",
    checkOutTime: "11:00",
    totalAllotment: 3,
    description:
      "Surrounded by cloud-forest pines and dramatic Andean peaks, this architectural glass-and-timber villa pairs wood-burning warmth with expansive valley views and private stargazing decks.",
    coordinates: { lat: -13.3324, lng: -72.1047 },
    heroImage:
      "https://images.unsplash.com/photo-1596394516093-501ba68a0ba6?auto=format&fit=crop&w=1200&q=85",
    gallery: [
      "https://images.unsplash.com/photo-1596394516093-501ba68a0ba6?auto=format&fit=crop&w=1200&q=85",
      "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=85",
      "https://images.unsplash.com/photo-1584132967334-10e028bd69f7?auto=format&fit=crop&w=1200&q=85",
      "https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?auto=format&fit=crop&w=1200&q=85",
    ],
    highlights: [
      {
        id: "an1",
        title: "Mountain Panorama",
        description: "Floor-to-ceiling forest canopy & glacier peaks.",
        icon: "sun",
      },
      {
        id: "an2",
        title: "Oxygen-Enriched Suite",
        description: "Gentle altitude comfort system for restful sleep.",
        icon: "shield",
      },
      {
        id: "an3",
        title: "Private Firepit Deck",
        description: "Nightly wood fireplace & telescope stargazing.",
        icon: "sparkles",
      },
    ],
    amenities: [
      { id: "aa1", label: "Private Stargazing Deck", category: "Room", icon: "Sun" },
      { id: "aa2", label: "Wood-Burning Fireplace", category: "Room", icon: "Flame" },
      { id: "aa3", label: "Organic Highland Dining", category: "Dining", icon: "Utensils" },
      { id: "aa4", label: "Starlink High-Speed Wi-Fi", category: "Room", icon: "Wifi" },
      { id: "aa5", label: "Botanical Spa Access", category: "Wellness", icon: "Sparkles" },
      { id: "aa6", label: "Guided Trail Concierge", category: "Service", icon: "Compass" },
    ],
    ratePlans: STANDARD_RATE_PLANS,
    itinerary: [
      {
        day: 1,
        title: "Forest Arrival & Fireplace",
        subtitle: "Coca leaf tea welcome, canopy walk & hearth dinner.",
        tags: ["Nature", "Dining"],
        images: [
          "https://images.unsplash.com/photo-1596394516093-501ba68a0ba6?auto=format&fit=crop&w=600&q=80",
          "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=600&q=80",
        ],
      },
    ],
  },
  {
    id: "room-whitay-cabin",
    slug: "whitay-alpine-glass-cabin",
    name: "Whitay Alpine Glass Cabin",
    propertyName: "Whitay Hotel & Retreat",
    location: "Lake Buna, Switzerland",
    country: "Switzerland",
    region: "Europe",
    category: "Cabins",
    climateOptions: ["AC", "NON_AC"],
    nonAcDiscountMinor: 1500,
    distanceLabel: "220 meters from Alpine Pier",
    rating: 5.0,
    reviewCount: 213,
    baseNightlyMinor: 18000,
    taxRate: 0.08,
    cityFeePerNightMinor: 900,
    maxAdults: 2,
    maxChildren: 0,
    sizeSqm: 48,
    bedConfig: "1 Panoramic King Bed",
    checkInTime: "15:00",
    checkOutTime: "11:00",
    totalAllotment: 6,
    description:
      "A warm Nordic-inspired timber and glass retreat tucked beneath pine canopies beside Lake Buna. Features an outdoor cedar hot tub, radiant floor heating, and evening gourmet fondue service.",
    coordinates: { lat: 46.0207, lng: 7.7491 },
    heroImage:
      "https://images.unsplash.com/photo-1518733057094-95b53143d2a7?auto=format&fit=crop&w=1200&q=85",
    gallery: [
      "https://images.unsplash.com/photo-1518733057094-95b53143d2a7?auto=format&fit=crop&w=1200&q=85",
      "https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=1200&q=85",
      "https://images.unsplash.com/photo-1540518614846-7eded433c457?auto=format&fit=crop&w=1200&q=85",
      "https://images.unsplash.com/photo-1531366936337-7c912a4589a7?auto=format&fit=crop&w=1200&q=85",
    ],
    highlights: [
      {
        id: "w1",
        title: "Outdoor Cedar Hot Tub",
        description: "Steaming pine-view tub ready 24 hours a day.",
        icon: "waves",
      },
      {
        id: "w2",
        title: "Lakeside Pier Access",
        description: "Private kayaks & morning cold-plunge dock.",
        icon: "sun",
      },
    ],
    amenities: [
      { id: "wa1", label: "Outdoor Hot Tub", category: "Wellness", icon: "Waves" },
      { id: "wa2", label: "Dinner & Wine Pairing", category: "Dining", icon: "Utensils" },
      { id: "wa3", label: "Fiber Wi-Fi", category: "Room", icon: "Wifi" },
      { id: "wa4", label: "King Feather Bedding", category: "Room", icon: "BedDouble" },
      { id: "wa5", label: "Sauna Cabin Access", category: "Wellness", icon: "Flame" },
      { id: "wa6", label: "EV Charger Parking", category: "Service", icon: "Car" },
    ],
    ratePlans: STANDARD_RATE_PLANS,
    itinerary: [
      {
        day: 1,
        title: "Lakeside Sauna & Hot Tub",
        subtitle: "Check-in, sunset kayak glide, and cedar tub under the pines.",
        tags: ["Wellness", "Nature"],
        images: [
          "https://images.unsplash.com/photo-1518733057094-95b53143d2a7?auto=format&fit=crop&w=600&q=80",
          "https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=600&q=80",
        ],
      },
    ],
  },
  {
    id: "room-ubud-bali",
    slug: "ubud-mist-bamboo-pavilion",
    name: "Ubud Mist Bamboo Pavilion",
    propertyName: "Travelexa Jungle Retreat",
    location: "Ubud, Bali",
    country: "Indonesia",
    region: "Asia",
    category: "Villas",
    climateOptions: ["NON_AC", "AC"],
    nonAcDiscountMinor: 2000,
    distanceLabel: "1.2 km from Rice Terraces",
    rating: 5.0,
    reviewCount: 340,
    baseNightlyMinor: 16500,
    taxRate: 0.11,
    cityFeePerNightMinor: 800,
    maxAdults: 2,
    maxChildren: 1,
    sizeSqm: 74,
    bedConfig: "1 Four-Poster Teak King",
    checkInTime: "14:00",
    checkOutTime: "12:00",
    totalAllotment: 5,
    description:
      "Elevated above emerald jungle ravines in Ubud, this open-air bamboo pavilion blends handcrafted Balinese teak, cascading infinity water, and tranquil dawn mist.",
    coordinates: { lat: -8.5069, lng: 115.2625 },
    heroImage:
      "https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=1200&q=85",
    gallery: [
      "https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=1200&q=85",
      "https://images.unsplash.com/photo-1571896349842-33c89424de2d?auto=format&fit=crop&w=1200&q=85",
      "https://images.unsplash.com/photo-1560185007-cde436f6a4d0?auto=format&fit=crop&w=1200&q=85",
      "https://images.unsplash.com/photo-1540541338287-41700207dee6?auto=format&fit=crop&w=1200&q=85",
    ],
    highlights: [
      {
        id: "b1",
        title: "Jungle Infinity Edge",
        description: "Cantilevered plunge pool over tropical ravine.",
        icon: "waves",
      },
      {
        id: "b2",
        title: "Morning Yoga Deck",
        description: "Complimentary sunrise breathwork & yoga session.",
        icon: "sparkles",
      },
    ],
    amenities: [
      { id: "ba1", label: "Jungle Plunge Pool", category: "Wellness", icon: "Waves" },
      { id: "ba2", label: "Tropical Flower Bath", category: "Wellness", icon: "Sparkles" },
      { id: "ba3", label: "Floating Breakfast", category: "Dining", icon: "Coffee" },
      { id: "ba4", label: "High-Speed Wi-Fi", category: "Room", icon: "Wifi" },
      { id: "ba5", label: "Scooter & Driver Desk", category: "Service", icon: "Car" },
    ],
    ratePlans: STANDARD_RATE_PLANS,
    itinerary: [
      {
        day: 1,
        title: "Ravine Plunge & Spa",
        subtitle: "Welcome lemongrass drink & twilight flower bath.",
        tags: ["Wellness", "Relaxation"],
        images: [
          "https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=600&q=80",
          "https://images.unsplash.com/photo-1571896349842-33c89424de2d?auto=format&fit=crop&w=600&q=80",
        ],
      },
    ],
    isFeatured: true,
  },
  {
    id: "room-paris-loft",
    slug: "le-marais-terrace-atelier",
    name: "Le Marais Terrace Atelier",
    propertyName: "Maison Saint-Honoré",
    location: "Le Marais, Paris",
    country: "France",
    region: "Europe",
    category: "Boutique",
    climateOptions: ["AC"],
    nonAcDiscountMinor: 0,
    distanceLabel: "350 meters from Place des Vosges",
    rating: 4.8,
    reviewCount: 189,
    baseNightlyMinor: 28500,
    taxRate: 0.1,
    cityFeePerNightMinor: 1600,
    maxAdults: 2,
    maxChildren: 0,
    sizeSqm: 45,
    bedConfig: "1 Parisian King Bed",
    checkInTime: "15:00",
    checkOutTime: "12:00",
    totalAllotment: 4,
    description:
      "Chevron oak parquet, tall Haussmannian casement windows, and a quiet wrought-iron balcony overlooking Paris rooftops. Moments from boutique galleries and morning bakeries.",
    coordinates: { lat: 48.8556, lng: 2.3655 },
    heroImage:
      "https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=1200&q=85",
    gallery: [
      "https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=1200&q=85",
      "https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&w=1200&q=85",
      "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=1200&q=85",
    ],
    highlights: [
      {
        id: "p1",
        title: "Rooftop Balcony",
        description: "Morning croissants over classic zinc rooftops.",
        icon: "coffee",
      },
      {
        id: "p2",
        title: "Gallery Quarter",
        description: "Walkable to museums, cafes & Metro.",
        icon: "mapPin",
      },
    ],
    amenities: [
      { id: "pa1", label: "Private Paris Balcony", category: "Room", icon: "Sun" },
      { id: "pa2", label: "Artisan Bakery Delivery", category: "Dining", icon: "Coffee" },
      { id: "pa3", label: "Marble Soaking Tub", category: "Wellness", icon: "Sparkles" },
      { id: "pa4", label: "Fiber Wi-Fi", category: "Room", icon: "Wifi" },
      { id: "pa5", label: "24h Concierge", category: "Service", icon: "Bell" },
    ],
    ratePlans: STANDARD_RATE_PLANS,
    itinerary: [
      {
        day: 1,
        title: "Marais Walk & Bistro",
        subtitle: "Check-in, Seine sunset stroll, and candlelit bistro dinner.",
        tags: ["Culture", "Dining"],
        images: [
          "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=600&q=80",
          "https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=600&q=80",
        ],
      },
    ],
  },
];
