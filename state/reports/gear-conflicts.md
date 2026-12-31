# Camera data: conflicts between sources

Written by `tools/gear-import.mjs`. The first source wins; check a row against the manufacturer
before changing anything. Many differences are the full sensor versus the recorded area.

| Camera                            | Used      | Width (mm) | Other source | Width (mm) |
| --------------------------------- | --------- | ---------- | ------------ | ---------- |
| ARRI ALEXA Classic                | openspecs | 26.14      | ember        | 23.76      |
| ARRI ALEXA M                      | openspecs | 26.14      | ember        | 23.76      |
| ARRI ALEXA Classic                | openspecs | 26.14      | ember        | 23.76      |
| ARRI ALEXA Studio                 | openspecs | 26.14      | ember        | 23.76      |
| ARRI AMIRA                        | openspecs | 26.4       | ember        | 28.25      |
| Canon EOS C300 Mark II            | openspecs | 26.4       | ember        | 24.6       |
| Canon EOS C700                    | openspecs | 26.21      | ember        | 24         |
| Canon EOS C700 GS PL              | openspecs | 26.21      | ember        | 24         |
| Panasonic VariCam 35              | openspecs | 26.69      | ember        | 23.6       |
| Panasonic VariCam LT              | openspecs | 26.69      | ember        | 23.6       |
| Panasonic VariCam Pure            | openspecs | 26.69      | ember        | 23.6       |
| ARRI ALEXA Classic                | openspecs | 26.14      | holmes       | 23.76      |
| ARRI ALEXA M                      | openspecs | 26.14      | holmes       | 23.76      |
| ARRI ALEXA Classic                | openspecs | 26.14      | holmes       | 23.76      |
| ARRI ALEXA Studio                 | openspecs | 26.14      | holmes       | 23.76      |
| ARRI AMIRA Advanced               | ember     | 28.25      | holmes       | 26.4       |
| ARRI AMIRA Premium                | ember     | 28.25      | holmes       | 26.4       |
| Blackmagic Cinema Camera          | openspecs | 15.81      | holmes       | 16.64      |
| Blackmagic Micro Studio Camera 4K | ember     | 13.06      | holmes       | 17.3       |
| Blackmagic Studio Camera 4K       | ember     | 13.06      | holmes       | 9.63       |
| Blackmagic Studio Camera HD       | ember     | 12.48      | holmes       | 7.18       |
| Blackmagic URSA 4K                | ember     | 21.12      | holmes       | 23.04      |
| Blackmagic URSA Broadcast         | ember     | 13.06      | holmes       | 6.17       |
| Blackmagic URSA Mini 4k           | ember     | 22         | holmes       | 21.12      |
| Canon EOS C200                    | openspecs | 26.4       | holmes       | 24.4       |
| Canon EOS C300 Mark II            | openspecs | 26.4       | holmes       | 24.6       |
| Canon EOS C500                    | openspecs | 26.2       | holmes       | 24.6       |
| Canon EOS C700                    | openspecs | 26.21      | holmes       | 28.9       |
| Canon EOS C700 GS PL              | openspecs | 26.21      | holmes       | 28.9       |
| Canon XC10 4K Camcorder           | ember     | 12.8       | holmes       | 13.2       |
| DJI Phantom 4                     | ember     | 6.17       | holmes       | 13.2       |
| DJI Phantom 4 Advanced            | ember     | 12.8       | holmes       | 13.2       |
| DJI Phantom 4 Pro                 | ember     | 12.8       | holmes       | 13.2       |
| DJI Zenmuse X4S                   | ember     | 12.8       | holmes       | 13.2       |
| GoPro HD HERO                     | ember     | 5.76       | holmes       | 6.17       |
| GoPro HD HERO2                    | ember     | 5.76       | holmes       | 6.17       |
| GoPro HERO                        | ember     | 4.57       | holmes       | 6.17       |
| GoPro HERO3 Silver Edition        | ember     | 5.37       | holmes       | 6.17       |
| GoPro HERO3 White Edition         | ember     | 5.76       | holmes       | 6.17       |
| GoPro HERO3+ Silver Edition       | ember     | 5.37       | holmes       | 6.17       |
| GoPro HERO4 Session               | ember     | 4.57       | holmes       | 6.17       |
| GoPro HERO4 Silver                | ember     | 5.37       | holmes       | 6.17       |
| GoPro HERO5 Session               | ember     | 4.54       | holmes       | 6.17       |
| Panasonic AG-UX180                | ember     | 12.8       | holmes       | 13.2       |
| Panasonic AG-UX90                 | ember     | 12.8       | holmes       | 13.2       |
| Panasonic VariCam 35              | openspecs | 26.69      | holmes       | 23.6       |
| Panasonic VariCam AJ-HDC27H       | ember     | 9.59       | holmes       | 8.8        |
| Panasonic VariCam LT              | openspecs | 26.69      | holmes       | 23.6       |
| Panasonic VariCam Pure            | openspecs | 26.69      | holmes       | 23.6       |
| Panavision HD-900F                | ember     | 9.59       | holmes       | 8.8        |
| Panavision Millennium DXL         | ember     | 40.96      | holmes       | 30.72      |
| RED EPIC MYSTERIUM-X              | openspecs | 27.7       | holmes       | 30.72      |
| RED EPIC-W 5K                     | ember     | 30.72      | holmes       | 25.6       |
| RED ONE MX                        | openspecs | 24.2       | holmes       | 27.65      |
| Sony F23                          | ember     | 9.59       | holmes       | 8.8        |
| Sony HDC-4800                     | ember     | 23.6       | holmes       | 8.8        |
| Sony HDC-F950                     | ember     | 9.59       | holmes       | 8.8        |
| Sony HDC-P1                       | ember     | 9.59       | holmes       | 6.17       |
| Sony HDR-AZ1VR                    | ember     | 6.19       | holmes       | 5.76       |
| Sony HDW-F900R                    | ember     | 9.59       | holmes       | 8.8        |
| Sony PMW-EX1                      | ember     | 6.97       | holmes       | 8.8        |
| Sony PMW-EX3                      | ember     | 6.97       | holmes       | 8.8        |
| Sony SRW-9000                     | ember     | 9.59       | holmes       | 8.8        |
| Sony SRW-9000PL                   | ember     | 23.6       | holmes       | 8.8        |
| Sony UMC-S3C                      | ember     | 36         | holmes       | 23.5       |

## Dropped: impossible size

- RED EPIC DRAGON · 6K 4:1 (firmware v6.2): 30.72 × 7.68 mm
- RED EPIC DRAGON · 6K 8:1 (firmware v6.2): 30.72 × 3.84 mm
- RED EPIC DRAGON · 5.5K 4:1 (firmware v6.2): 28.16 × 7.04 mm
- RED EPIC DRAGON · 5.5K 8:1 (firmware v6.2): 28.16 × 3.52 mm
- RED EPIC DRAGON · 5K 4:1 (firmware v6.2): 25.6 × 6.4 mm
- RED EPIC DRAGON · 5K 8:1 (firmware v6.2): 25.6 × 3.2 mm
- RED EPIC DRAGON · 4.5K 4:1 (firmware v6.2): 23.04 × 5.76 mm
- RED EPIC DRAGON · 4.5K 8:1 (firmware v6.2): 23.04 × 2.88 mm
- RED EPIC DRAGON · 4K 4:1 (firmware v6.2): 20.48 × 5.12 mm
- RED EPIC DRAGON · 4K 8:1 (firmware v6.2): 20.48 × 2.56 mm
- RED EPIC DRAGON · 3.5K 4:1 (firmware v6.2): 17.92 × 4.48 mm
- RED EPIC DRAGON · 3.5K 8:1 (firmware v6.2): 17.92 × 2.24 mm
- RED EPIC DRAGON · 3K 4:1 (firmware v6.2): 15.36 × 3.84 mm
- RED EPIC DRAGON · 3K 8:1 (firmware v6.2): 15.36 × 1.92 mm
- RED EPIC DRAGON · 2.5K 4:1 (firmware v6.2): 12.8 × 3.2 mm
- RED EPIC DRAGON · 2.5K 8:1 (firmware v6.2): 12.8 × 1.6 mm
- RED EPIC DRAGON · 2K 4:1 (firmware v6.2): 10.24 × 2.56 mm
- RED EPIC DRAGON · 2K 8:1 (firmware v6.2): 10.24 × 1.28 mm
- RED V-RAPTOR [X] 8K VV · 4K 8:1: 20.48 × 2.46 mm
- RED V-RAPTOR 8K S35 · 4K 8:1: 13.105 × 1.637925925925926 mm
- RED V-RAPTOR 8K VV · 4K 8:1: 20.48 × 2.56 mm
- RED V-RAPTOR XE 8K VV · 4K 8:1: 20.48 × 2.46 mm
- RED V-RAPTOR XL [X] 8K VV · 4K 8:1: 20.48 × 2.46 mm
- RED V-RAPTOR XL 8K S35 · 4K 8:1: 13.105 × 1.637925925925926 mm
- RED V-RAPTOR XL 8K VV · 4K 8:1: 20.48 × 2.56 mm

## Left out: no sensor size in any source

- DJI Osmo Pocket 3
- Leica SL2
- Leica SL2-S
- Leica SL3
- Leica SL3-S
- Sony PXW-FS5M2
