# Store media

Everything here is ready to upload. Panels are numbered in upload order: a device runs across the gap between neighbours, so keep the order.

## App Store Connect

| Folder                 | Slot                     | Size        |
| ---------------------- | ------------------------ | ----------- |
| `ios/iphone-6.3`       | iPhone, 6.3" (required)  | 1206 × 2622 |
| `ios/iphone-6.9`       | iPhone, 6.9"             | 1320 × 2868 |
| `ios/ipad-13`          | iPad, 13" (required)     | 2752 × 2064 |
| `ios/iphone-duo-inner` | iPhone Duo, inner screen | 2853 × 2007 |
| `ios/iphone-duo-outer` | iPhone Duo, outer screen | 1398 × 2034 |
| `ios/icon-1024.png`    | Icon, for reference      | 1024 × 1024 |

## Google Play Console

| File or folder                | Slot                                         | Size        |
| ----------------------------- | -------------------------------------------- | ----------- |
| `android/icon-512.png`        | App icon                                     | 512 × 512   |
| `android/feature-graphic.png` | Feature graphic                              | 1024 × 500  |
| `android/phone`               | Phone screenshots                            | 1440 × 2560 |
| `android/phone-frameless`     | The same without a phone body: use one set   | 1440 × 2560 |
| `android/tablet`              | 7" and 10" tablet screenshots, no added text | 2560 × 1440 |

Google advises against device frames. The framed set is allowed, but the frameless one is the safer choice for being featured.

## Web and mockups

- `web/social-1200x630.png`: link preview
- `web/github-social-1280x640.png`: the repository's social preview
- `web/hero-2400x1200.png`: page header
- `mockups/`: how the listings look in each store, and the app across devices

## Changing them

`source.zip` holds the scripts, the raw captures and the capture-only changes to the app. Its `README.md` has the steps.

The phone is our own model, because Apple does not allow its product images to be tilted or cropped. Every name, place and code is made up. In the Scan shots a rendered still stands in for the camera, and the app's own reader reads it.
