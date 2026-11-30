# Photo credits and replacement notes

All photos are free-to-use Unsplash images (Unsplash License), downloaded and converted to WebP.
They are generic healthcare imagery: none of these people are MedConnect doctors, and the site
never presents them as such. Replace them with your own photography when you have it.

| File | Used for | Source |
| --- | --- | --- |
| hero/doctor-welcome.webp (+ -800) | Home hero | https://unsplash.com/photos/1559839734-2b71ea197ec2 |
| services/video-consultation.webp | Home "Video consultation" card | https://unsplash.com/photos/1576091160399-112ba8d25d1d |
| services/family-care.webp | Home "Your family's care" / trust section | https://unsplash.com/photos/1584515933487-779824d29309 |
| auth/doctor-stethoscope.webp | Login / sign-up side panel | https://unsplash.com/photos/1638202993928-7267aad84c31 |

Illustrations (hero shapes, how-it-works, empty states, 404) are original inline SVGs in
`src/components/illustrations.tsx`, drawn in the brand palette; no third-party illustration set is used.

## Home page specialty and condition circles

Which picture each specialty or condition gets is decided by keyword in
`src/components/medical-art.tsx`. Unknown specialties fall back to `specialties/general.webp`,
unknown conditions to `conditions/fever.webp`. To swap a picture, replace the file with one of the
same name: specialties are square photos or icons on a transparent square, conditions are square images on a transparent background.

### Specialties (`specialties/*.webp`, 320px squares)

| File | Source | Licence |
| --- | --- | --- |
| general.webp | https://www.pexels.com/photo/5998477/ | Pexels License |
| psychiatry.webp | https://www.pexels.com/photo/7176321/ | Pexels License |
| cardiology-icon, pediatrics-icon, gynecology-icon, dentistry-icon, ent-icon, orthopedics-icon, neurology-icon | Microsoft Fluent Emoji 3D (https://github.com/microsoft/fluentui-emoji), centred on a transparent square | MIT |
| dermatology.webp | Supplied by the project owner (facial laser treatment photo) | **Unknown: confirm before public launch** |
| eye.webp | Supplied by the project owner (eye test photo) | **Unknown: confirm before public launch** |
| gastroenterology.webp | Supplied by the project owner (3D digestive system render) | **Unknown: confirm before public launch** |

### Conditions (`conditions/*.webp`)

| File | Source | Licence |
| --- | --- | --- |
| asthma, diabetes, dengue | Original drawings made for MedConnect; editable SVG sources sit next to them | Yours |
| blood-pressure.webp | Supplied by the project owner (heart with blood-pressure gauge) | **Unknown: confirm before public launch** |
| headache.webp | Supplied by the project owner (woman with headache) | **Unknown: confirm before public launch** |
| fever.webp | Supplied by the project owner (man with thermometer) | **Unknown: confirm before public launch** |
| mental-health.webp | Supplied by the project owner (head with brain icon) | **Unknown: confirm before public launch** |

The owner-supplied images look like they come from stock or icon sites, some of which require a paid
licence or an attribution line. Fine for a demo; check each one's terms, or replace it, before the
site goes public.
