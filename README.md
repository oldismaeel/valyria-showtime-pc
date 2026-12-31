# Valyria Show Time

Official release distribution repository for **Valyria Show Time** (Windows Desktop App).

> **Note:** Source code is not hosted in this repository. This repository is used exclusively for publishing compiled installers, signatures, and automated update manifests (`latest.json`).

## 📥 Download

Go to the [Releases](../../releases/latest) page and download the latest installer:

* **Windows (x64):** `Valyria.Show.Time_<version>_x64-setup.exe`

Run the installer to install the application on your PC.

## ✨ Features

* **Watchlist Management:** Add movies and shows directly to your watchlist from full list views.
* **Automatic Updates:** Built-in updater checks GitHub Releases automatically, notifies you when a new version is available, and installs updates seamlessly.
* **Verified Builds:** All installers are cryptographically signed to ensure integrity during auto-updates.

## 🔄 Updates

If you already have **Valyria Show Time** installed, the app will automatically check for new versions on startup and prompt you to download and install the latest release.

You can also manually download the newest release anytime from the [Releases](../../releases) page.

## 📦 Release Assets

Each published release includes:
* `Valyria.Show.Time_<version>_x64-setup.exe` — Windows NSIS installer
* `Valyria.Show.Time_<version>_x64-setup.exe.sig` — Signature file for update verification
* `latest.json` — Auto-updater manifest used by the app
