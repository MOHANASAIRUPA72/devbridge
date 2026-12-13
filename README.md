# DevBridge Workbench

A browser-based **REST API Tester** and **Hardware Serial Monitor** built with React, TypeScript, and the Web Serial API _ bridging web development and embedded hardware debugging in a single interface.

## Key Features
* **REST API Tester:** Send `GET`, `POST`, `PUT`,and `DELETE` requests with custom JSON headers/bodies, response time metrics, and formatted JSON output.
* **Hardware Serial Monitor:** Connect directly to USB serial microcontrollers (Arduino, ESP32, STM32) at `9600` or `115200` baud using the browser's Web Serial API.
* **Mock Device Simulator:** Built-in virtual telemetry generator streaming real-time JSON sensor packets (`tempC`, `vcc`, `status`) so anyone can test the workbench without physical hardware.

## Tech Stack
* **Frontend:** React, TypeScript, Vite
* **Hardware Interface:** W3C Web Serial API (`navigator.serial`)

## Run Locally
```bash
npm install
npm run dev
```