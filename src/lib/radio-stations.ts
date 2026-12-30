export type RadioStation={id:string;name:string;tags:string;url:string};
export const turkishStations:RadioStation[]=[
  {
    "id": "akustik",
    "name": "JoyTürk Akustik",
    "tags": "Türkçe akustik",
    "url": "https://playerservices.streamtheworld.com/api/livestream-redirect/JOYTURK_AKUSTIK_SC"
  },
  {
    "id": "powerturk-akustik",
    "name": "PowerTürk Akustik",
    "tags": "Türkçe akustik",
    "url": "https://listen.powerapp.com.tr/powerturkakustik/mpeg/icecast.audio"
  },
  {
    "id": "powerturk-slow",
    "name": "PowerTürk Slow",
    "tags": "Türkçe slow",
    "url": "https://listen.powerapp.com.tr/powerturkslow/mpeg/icecast.audio"
  },
  {
    "id": "retroturk",
    "name": "RetroTürk",
    "tags": "Türkçe nostalji",
    "url": "https://playerservices.streamtheworld.com/api/livestream-redirect/RETROTURK_SC"
  },
  {
    "id": "super",
    "name": "Süper FM",
    "tags": "Türkçe pop",
    "url": "https://playerservices.streamtheworld.com/api/livestream-redirect/SUPER_FM_SC"
  },
  {
    "id": "powerturk",
    "name": "PowerTürk",
    "tags": "Türkçe pop",
    "url": "https://listen.powerapp.com.tr/powerturk/mpeg/icecast.audio"
  }
];
export const radioStations:RadioStation[]=[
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
export const stations=[...turkishStations,...radioStations];
const clock=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Istanbul',hour:'2-digit',hourCycle:'h23'});
export function scheduledStation(now=new Date()){
 const hour=Number(clock.format(now));
 const id=hour<9||hour>=21?'powerturk-slow':hour<12?'joy':hour<15?'akustik':hour<18?'retroturk':'joy';
 return stations.find(s=>s.id===id)!;
}
