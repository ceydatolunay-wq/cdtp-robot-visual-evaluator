# Two-Wheeled Indoor Patient Assistance Robot — Mobile Visual Evaluator (Module D)

A browser-based mobile monitoring and automated visual evaluation application developed for the **Yıldız Technical University (YTU) Multidisciplinary Design Project (ÇDTP)**.

## Overview
This module acts as an automated visual referee using a fixed smartphone camera and wireless telemetry to evaluate a two-wheeled self-balancing patient assistance robot against standardized acceptance tests:
- **Real-Time 3-Color Visual Tracking:** Uses client-side computer vision (`HTML5 Canvas` + pure RGB dominance filtering, 10×10 grid noise rejection, and EMA smoothing) to track the robot (Red), medication box (Blue), and charging station (Green).
- **Calibration & Distance Measurement:** Dynamically calibrates pixels-to-centimeters using the known 14.5 cm red robot marker width to measure travel distance (0.8–1.2 m acceptance range) and motion direction.
- **Load & Docking Verification:** Tracks both relative parallel motion and direct Euclidean distance (> 10 cm threshold) between the robot and the medication box to detect drops instantaneously, and verifies charging station proximity (< 25 cm approaching, < 10 cm docked / ready to charge).
- **4 Automated Test Modes:** Supports *Static Balance (30s)*, *Navigation (0.8–1.2 m)*, *Charging Verification*, and *Full Integrated Task* with automatic **PASS / FAIL** verdicts.
- **1 Hz Telemetry & Tamper-Proof Reporting:** Connects to the robot via WebSocket to monitor live tilt angle, battery, and charging status, while recording test video (`.webm`) and exporting SHA-256 signed test reports (`.txt`).

## Tech Stack
- **Frontend & Vision:** HTML5, CSS3, Vanilla JavaScript (Canvas API, MediaDevices API, RGB Dominance Filtering)
- **Recording & Security:** MediaRecorder API (`.webm` video capture), Web Crypto API (`SHA-256` hashing)
- **Communication:** WebSocket (`ws://192.168.4.1`) over ESP32 Wi-Fi AP (1 Hz JSON Telemetry)
- **Deployment:** GitHub Pages (HTTPS for mobile camera access)

## Telemetry Format (1 Hz JSON)
```json
{
  "seq": 1,
  "tilt": 12.5,
  "chg": 1,
  "bat": 85,
  "cmd": "FWD"
}
```

## Current Status
- [x] Project setup & mobile camera stream
- [x] Pure RGB 3-color tracking (Red: Robot, Blue: Med Box, Green: Station) with grid noise filtering & EMA smoothing
- [x] Pixel-to-centimeter calibration (14.5 cm marker) & distance measurement (0.8–1.2 m)
- [x] Medication box parallel-motion & distance (> 10 cm) drop detection
- [x] Charging station proximity (< 25 cm) & docking (< 10 cm) verification
- [x] 4 test modes, timer, and automatic PASS / FAIL evaluation
- [x] 1 Hz WebSocket telemetry receiver, video recording, and SHA-256 report export
- [ ] Live end-to-end integration test with physical robot hardware