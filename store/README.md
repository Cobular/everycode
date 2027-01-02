# Store media

Everything here is ready to upload. Panels are numbered in upload order: a device runs across the gap between neighbours, so keep the order.

## App Store Connect

| File or folder      | Slot                    | Size        |
| ------------------- | ----------------------- | ----------- |
| `ios/iphone-6.3`    | iPhone, 6.3" (required) | 1206 × 2622 |
| `ios/iphone-6.9`    | iPhone, 6.9"            | 1320 × 2868 |
| `ios/ipad-13`       | iPad, 13" (required)    | 2752 × 2064 |
| `ios/iphone-duo`    | iPhone Duo              | 2853 × 2007 |
| `ios/header.png`    | Product page header     | 3840 × 1646 |
| `ios/icon-1024.png` | Icon, for reference     | 1024 × 1024 |

iPhone Duo has one wide set for both screens: about two and a half panels show when it is open, and one when it is folded. Apple does not say how it arranges a mix of shapes, so there is no separate folded set.

The header shows on iOS 27 and later, and each device crops it differently. Its words stay inside Apple's safe area; check the rest with the preview tool in App Store Connect.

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
- `mockups/`: how the listings look in each store and on iPhone Duo, and the app across devices

## Changing them

`source.zip` holds the scripts, the raw captures and the capture-only changes to the app. Its `README.md` has the steps.

The phone is our own model, because Apple does not allow its product images to be tilted or cropped. Every name, place and code is made up. In the Scan shots a rendered still stands in for the camera, and the app's own reader reads it.
