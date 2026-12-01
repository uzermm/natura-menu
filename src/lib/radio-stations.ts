export type RadioStation={id:string;name:string;tags:string;url:string};
export const radioStations:RadioStation[]=[
  {
    "id": "fip-main",
    "name": "FIP Ana Yayın",
    "tags": "Eklektik • Caz • Dünya",
    "url": "https://icecast.radiofrance.fr/fip-midfi.mp3"
  },
  {
    "id": "fip-jazz",
    "name": "FIP Jazz",
    "tags": "Caz • Klasik & Modern",
    "url": "https://icecast.radiofrance.fr/fipjazz-midfi.mp3"
  },
  {
    "id": "fip-groove",
    "name": "FIP Groove",
    "tags": "Soul • Funk • R&B",
    "url": "https://icecast.radiofrance.fr/fipgroove-midfi.mp3"
  },
  {
    "id": "rp-mellow",
    "name": "Radio Paradise Mellow Mix",
    "tags": "Sakin Kafe • Akustik",
    "url": "https://stream.radioparadise.com/mellow-128"
  }
];
export const turkishStations:RadioStation[]=[
  {
    "id": "super",
    "name": "Süper FM",
    "tags": "Türkçe pop",
    "url": "https://playerservices.streamtheworld.com/api/livestream-redirect/SUPER_FM_SC"
  },
  {
    "id": "akustik",
    "name": "JoyTürk Akustik",
    "tags": "Türkçe akustik",
    "url": "https://playerservices.streamtheworld.com/api/livestream-redirect/JOYTURK_AKUSTIK_SC"
  },
  {
    "id": "joy",
    "name": "Joy FM",
    "tags": "Yabancı soft pop",
    "url": "https://playerservices.streamtheworld.com/api/livestream-redirect/JOY_FM_SC"
  },
  {
    "id": "metro",
    "name": "Metro FM",
    "tags": "Yabancı pop",
    "url": "https://playerservices.streamtheworld.com/api/livestream-redirect/METRO_FM_SC"
  }
];
