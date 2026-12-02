# Two-Wheeled Indoor Patient Assistance Robot — Mobile Visual Evaluator (Module D)

A browser-based mobile monitoring and visual evaluation application developed for the **Yıldız Technical University (YTU) Multidisciplinary Design Project (ÇDTP)**.

## Overview
This module acts as an automated visual referee using a fixed smartphone camera and wireless telemetry to evaluate a two-wheeled self-balancing patient assistance robot against standardized acceptance tests:
- **Real-Time Visual Tracking:** Tracks the robot's position, motion direction, and traveled distance (0.8–1.2 m acceptance range) using client-side computer vision (`HTML5 Canvas` + JavaScript).
- **Load & Docking Verification:** Monitors medication box stability during transport and verifies autonomous alignment at the charging station.
- **1 Hz Telemetry & Reporting:** Receives live tilt angle and hardware charging status from the robot, automatically determines **PASS / FAIL** outcomes, and generates timestamped, tamper-proof test records.

## Tech Stack
- **Frontend & Vision:** HTML5, CSS3, Vanilla JavaScript (Canvas API, MediaDevices API)
- **Communication:** Web Bluetooth (BLE) / 1 Hz Telemetry
- **Deployment:** GitHub Pages (HTTPS for mobile camera access)

## Current Status
- [x] Project setup & initial camera stream
- [x] Basic color-based object tracking prototype
- [x] Pixel-to-centimeter calibration & distance measurement (0.8–1.2 m)
- [ ] Medication box drop detection & charging station zone check
- [ ] 1 Hz robot telemetry integration & automated report export
