# Ruoai ChatGPT Wallpaper — v1.1

Free and open-source entertainment and personalization extension. Anyone may use, modify, redistribute or sell the original code under the MIT license. Third-party components retain their own licenses. Independent project; not affiliated with OpenAI or Wallpaper Engine.


## Showcase and wallpaper credits

Actual extension screenshots (not bundled wallpaper assets).

![ChatGPT wallpaper](docs/screenshots/chatgpt-wallpaper.webp)

![Wallpaper library](docs/screenshots/wallpaper-library.webp)

![Wallpaper settings](docs/screenshots/wallpaper-settings.webp)

Example wallpapers come from the [Wallpaper Engine Steam Workshop](https://steamcommunity.com/app/431960/workshop/). The featured wallpaper is titled 就这样吧; a matching Workshop listing credits JPL as uploader (exact item ID unverified). Other artwork credits and item IDs remain unverified. Third-party artwork is excluded from the project's MIT license. Confirm permission before public display; obtain wallpapers from their original Workshop listings.


## Install

After store approval, search for Ruoai · ChatGPT 壁纸 in Microsoft Edge Add-ons. Until then, download the [release ZIP](releases/Ruoai_ChatGPT_Wallpaper_v1.1.zip), extract it, open `edge://extensions/`, enable Developer mode and select Load unpacked. Choose the folder containing manifest.json. Refresh ChatGPT and open the extension popup.

Choose a built-in theme or import local images, videos or compatible scene packages. The Wallpaper Engine library supports local project folders and ZIP archives, saving without applying, download filtering, and frequently used sorting. Adjust dimming, scaling and positioning. Only import trusted projects. Optional window sharing requires explicit browser permission and does not request audio.

## Modify

Use Code > Download ZIP or clone `https://github.com/Ruo-ai/Ruoai-ChatGPT-Wallpaper.git` once published. Open `extension/` in a code editor. Edit popup HTML/CSS/JS for the popup, content JS/CSS for page appearance, or manifest.json for the extension name. Load the extension directory unpacked. After edits, reload the extension and refresh ChatGPT. For renderer changes, run `python extension/tests/build_renderer.py` from the repository root. Existing runtime files require no build for installation.

See the [Chinese beginner guide](README.md) for detailed steps and troubleshooting. See [privacy policy](docs/privacy.html), [license](LICENSE), and [third-party notices](THIRD_PARTY_NOTICES.md). Store approval and full browser compatibility are not guaranteed.
