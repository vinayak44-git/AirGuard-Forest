# Audio AI Module - Forest Threat Detection

## Overview

This module performs **edge-based acoustic threat detection** using Google's **YAMNet** model.

It identifies potential forest threats such as:

- Chainsaw
- Gunshot
- Explosion
- Fire Crackling
- Engine
- Vehicle
- Power Tool

When a threat is detected, the module sends an alert to the FastAPI backend.

---

## Folder Structure

```
audio_ai/
│
├── samples/
│   ├── chainsaw.wav
│   ├── gunshot.wav
│   ├── fire.wav
│   └── vehicle.wav
│
├── utils/
│   ├── audio.py
│   ├── labels.py
│   ├── predictor.py
│   └── sender.py
│
├── config.py
├── detect.py
├── test_audio_file.py
├── requirements.txt
└── README.md
```

---

## Features

- Audio classification using YAMNet
- Top-5 prediction display
- Forest threat filtering
- Configurable confidence threshold
- Sends alerts to FastAPI backend
- Supports WAV and MP3 audio files

---

## Installation

Create a virtual environment (recommended)

```bash
python -m venv venv
```

Activate the environment

Windows

```bash
venv\Scripts\activate
```

Install dependencies

```bash
pip install -r requirements.txt
```

---

## Running

Example

```bash
python detect.py samples/chainsaw.wav
```

or

```bash
python detect.py samples/gunshot.wav
```

---

## Threat Classes

The following labels trigger alerts:

- Chainsaw
- Gunshot, gunfire
- Machine gun
- Explosion
- Fire crackling
- Fire alarm
- Engine
- Light engine (high frequency)
- Vehicle
- Power tool
- Scream

---

## Output

Example

```
========== AUDIO ANALYSIS ==========

Machine gun                 99.75%
Gunshot, gunfire            99.08%
Explosion                   98.18%

===================================

🚨 THREAT DETECTED

Machine gun 99.75%
```

---

## Future Improvements

- Live microphone inference
- Raspberry Pi deployment
- TensorFlow Lite optimization
- Cooldown mechanism
- Continuous real-time monitoring