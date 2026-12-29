# Zenas Vision

Final vision inspection assistant for connector manufacturing, built with
React and SCSS.

The idea came from final vision work on the line: an operator checks every
connector for pin and socket condition, epoxy level and foreign object
debris (FOD) before the part moves on. This project puts that check on one
screen - capture the part with the camera, run the checks, record the
disposition for the lot.

## Features

- Operator sign-in screen
- Live part tracking first, like face tracking: camera finds and follows
  the connector with a box and contact dots before capture. Then live
  camera capture (front/back camera switch, zoom, tap to focus),
  photo upload, and demo
  samples for trying the station without a part in hand
- Part types: M-Series connector, cable assembly, pin contact, socket
  contact and connector housing
- Image checks with on-screen detection boxes:
  - Part identification and framing
  - Pin / socket count with numbered position markers (P1, P2, ...)
    and an optional expected pin count
  - Pin / contact alignment
  - Socket seating
  - Epoxy level - low, normal or high
  - Shell cleanliness - left side and right side separately
  - FOD detection around the work area
- Front side / back side workflow, so both sides of the part are
  checked and recorded
- Multiple parts mode: many connectors in one photo, each part gets
  its own box, verdict, epoxy, shell, FOD and pin count
- Part profiles (Micro-D 9-51 contacts, M12), hardware / insert / wire
  colour checks, operator sign-off
- Live auto-capture, lighting warning, golden sample compare
- Quality dashboard with first-pass yield and defect Pareto, shift
  report (PDF), defect library for labelled fail photos
- Focus view: the background darkens and only the detected part stays
  bright, with a crop-to-part re-check
- Pass / review / fail result with confidence, plus accept, rework and
  reject disposition
- Inspection history with filters, search and CSV export
- Visual inspection guide (good part, low/high epoxy, FOD, bent pin)
- Adjustable epoxy and FOD sensitivity, mirror camera and result sound
- Records and settings saved in the browser

## Demo access

- Username: `zenas`
- Password: `zenas`

Demo samples are built in: good part, low epoxy, high epoxy, FOD
present, dirty shell and multiple parts. Open the inspection page and pick one under the camera.

## Run locally

```bash
npm install
npm start
```

## Build

```bash
npm run build
```

Deployed on Netlify from the `main` branch (`netlify.toml` holds the
build settings).

## Project structure

```text
src/
  Assets/          logo
  Components/      Login, Shell, Inspection, History, Guide, Settings
  data/            part types and demo data
  styles/          SCSS variables and global styles
  utils/           image checks and demo sample drawing
```

## Note

This is a personal prototype and operator assistant, not a certified
inspection system. The checks measure the captured image in the browser.
A production version would be trained on labelled photos of real good and
defective parts and validated against the quality standard before use.
The operator always makes the final call.
