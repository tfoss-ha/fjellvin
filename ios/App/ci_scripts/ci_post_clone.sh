#!/bin/sh
# Xcode Cloud: kjores etter kloning av repository.
# Xcode Cloud har Homebrew og CocoaPods, men ikke Node.js - installerer det her.
set -e

export HOMEBREW_NO_INSTALL_CLEANUP=TRUE
export HOMEBREW_NO_AUTO_UPDATE=1

echo ">>> Installerer Node.js via Homebrew ..."
brew install node

cd "$CI_PRIMARY_REPOSITORY_PATH"

echo ">>> Installerer avhengigheter ..."
npm ci

echo ">>> Bygger web-app ..."
npm run build

echo ">>> Synkroniserer Capacitor ..."
npx cap sync ios

echo ">>> Forberedt for xcodebuild!"