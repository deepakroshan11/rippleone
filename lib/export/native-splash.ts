'use client';

import type { ImageLayer, Project } from '@/types/project';
import { appIconArt, mix } from '@/lib/graphics/splash-art';
import { renderPoster } from '@/lib/engine/canvas-render';
import type { ZipEntry } from '@/lib/zip';

/**
 * Native launch-screen assets. Android 12+ and iOS launch screens are static (a colour + a centred icon),
 * shown by the OS before your app starts; the animated splash (Lottie / video / React) plays right after.
 */

const ANDROID_DENSITIES: Array<[string, number]> = [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]];

function hex6(c: string | undefined, fallback: string): string {
  if (!c) return fallback;
  const m = c.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return fallback;
  const h = m[1].length === 3 ? m[1].split('').map(x => x + x).join('') : m[1];
  return `#${h.toUpperCase()}`;
}

/** Launch-screen background: the design's background colour. */
export function splashColor(project: Project): string {
  if (project.spec) return hex6(project.spec.palette.background, '#000000');
  const bg = project.background;
  if (bg.type === 'solid') return hex6(bg.color, '#000000');
  if (bg.type === 'gradient') return hex6(bg.stops[0]?.color, '#000000');
  return '#000000';
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load the app icon'));
    img.src = src;
  });
}

/** The app mark: the design's app icon if it has one, otherwise a letter badge in the brand colour. */
async function iconSource(project: Project): Promise<HTMLImageElement | null> {
  const layer = project.layers.find(l => l.type === 'image' && l.name === 'App Icon') as ImageLayer | undefined;
  if (layer) return loadImage(layer.props.src);
  const spec = project.spec;
  if (spec?.icon) {
    const p = spec.palette;
    return loadImage(appIconArt(spec.icon, { shape: 'squircle', from: p.primary, to: mix(p.primary, p.accent, 0.55), fg: '#FFFFFF' }));
  }
  return null;
}

/** Draw the mark centred on a transparent square: `iconFrac` of the canvas is the icon. */
async function renderIcon(project: Project, px: number, iconFrac: number): Promise<Uint8Array> {
  const c = document.createElement('canvas');
  c.width = c.height = px;
  const ctx = c.getContext('2d')!;
  const size = px * iconFrac;
  const img = await iconSource(project);
  if (img) {
    ctx.drawImage(img, (px - size) / 2, (px - size) / 2, size, size);
  } else {
    // Letter badge
    const primary = hex6(project.spec?.palette.primary, '#111111');
    const text = hex6(project.spec?.palette.text, '#FFFFFF');
    const letters = (project.spec?.monogram || project.name.trim().slice(0, 1) || 'R').toUpperCase();
    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.roundRect((px - size) / 2, (px - size) / 2, size, size, size * 0.24);
    ctx.fill();
    ctx.fillStyle = text === primary ? '#FFFFFF' : text;
    ctx.font = `800 ${size * 0.5}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letters, px / 2, px / 2 + size * 0.03);
  }
  const blob = await new Promise<Blob>((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('PNG failed'))), 'image/png'));
  return new Uint8Array(await blob.arrayBuffer());
}

function rgb(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

const IOS_STORYBOARD = (bg: string) => {
  const { r, g, b } = rgb(bg);
  const f = (v: number) => (v / 255).toFixed(3);
  return `<?xml version="1.0" encoding="UTF-8"?>
<document type="com.apple.InterfaceBuilder3.CocoaTouch.Storyboard.XIB" version="3.0" toolsVersion="21701" targetRuntime="iOS.CocoaTouch" propertyAccessControl="none" useAutolayout="YES" launchScreen="YES" useTraitCollections="YES" useSafeAreas="YES" colorMatched="YES" initialViewController="01J-lp-oVM">
    <device id="retina6_12" orientation="portrait" appearance="light"/>
    <dependencies>
        <plugIn identifier="com.apple.InterfaceBuilder.IBCocoaTouchPlugin" version="21679"/>
        <capability name="Named colors" minToolsVersion="9.0"/>
        <capability name="Safe area layout guides" minToolsVersion="9.0"/>
        <capability name="documents saved in the Xcode 8 format" minToolsVersion="8.0"/>
    </dependencies>
    <scenes>
        <scene sceneID="EHf-IW-A2E">
            <objects>
                <viewController id="01J-lp-oVM" sceneMemberID="viewController">
                    <view key="view" contentMode="scaleToFill" id="Ze5-6b-2t3">
                        <rect key="frame" x="0.0" y="0.0" width="393" height="852"/>
                        <autoresizingMask key="autoresizingMask" widthSizable="YES" heightSizable="YES"/>
                        <subviews>
                            <imageView clipsSubviews="YES" userInteractionEnabled="NO" contentMode="scaleAspectFit" image="SplashIcon" translatesAutoresizingMaskIntoConstraints="NO" id="Spl-Ic-0n1">
                                <rect key="frame" x="96.5" y="326" width="200" height="200"/>
                                <constraints>
                                    <constraint firstAttribute="width" constant="200" id="Spl-W-001"/>
                                    <constraint firstAttribute="height" constant="200" id="Spl-H-001"/>
                                </constraints>
                            </imageView>
                        </subviews>
                        <color key="backgroundColor" name="SplashBackground"/>
                        <constraints>
                            <constraint firstItem="Spl-Ic-0n1" firstAttribute="centerX" secondItem="Ze5-6b-2t3" secondAttribute="centerX" id="Spl-CX-001"/>
                            <constraint firstItem="Spl-Ic-0n1" firstAttribute="centerY" secondItem="Ze5-6b-2t3" secondAttribute="centerY" id="Spl-CY-001"/>
                        </constraints>
                    </view>
                </viewController>
                <placeholder placeholderIdentifier="IBFirstResponder" id="iYj-Kq-Ea1" userLabel="First Responder" sceneMemberID="firstResponder"/>
            </objects>
            <point key="canvasLocation" x="53" y="375"/>
        </scene>
    </scenes>
    <resources>
        <image name="SplashIcon" width="200" height="200"/>
        <namedColor name="SplashBackground">
            <color red="${f(r)}" green="${f(g)}" blue="${f(b)}" alpha="1" colorSpace="custom" customColorSpace="sRGB"/>
        </namedColor>
    </resources>
</document>
`;
};

/** Android + iOS launch-screen files, rooted at `${root}/android` and `${root}/ios`. */
export async function buildNativeSplash(project: Project, root: string, onProgress?: (p: number) => void): Promise<ZipEntry[]> {
  const bg = splashColor(project);
  const files: ZipEntry[] = [];
  const res = `${root}/android/app/src/main/res`;

  // Android 12+ splash icon: 288dp canvas, the icon must fit the inner 192dp circle → icon ≈ 136dp.
  for (const [i, [d, k]] of ANDROID_DENSITIES.entries()) {
    files.push({ name: `${res}/drawable-${d}/splash_icon.png`, data: await renderIcon(project, Math.round(288 * k), 136 / 288) });
    onProgress?.(0.1 + i * 0.1);
  }
  // Legacy (Android 11 and older) launch_background: a 96dp mark centred on the colour.
  for (const [d, k] of ANDROID_DENSITIES) {
    files.push({ name: `${res}/drawable-${d}/splash_legacy.png`, data: await renderIcon(project, Math.round(96 * k), 1) });
  }
  files.push({ name: `${res}/values/splash_colors.xml`, data: `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="splash_background">${bg}</color>
</resources>
` });
  files.push({ name: `${res}/values/splash_theme.xml`, data: `<?xml version="1.0" encoding="utf-8"?>
<!-- Android 12+ SplashScreen API. Needs: implementation "androidx.core:core-splashscreen:1.0.1"
     Set android:theme="@style/Theme.App.Starting" on your launcher activity and call installSplashScreen()
     before super.onCreate(). -->
<resources>
    <style name="Theme.App.Starting" parent="Theme.SplashScreen">
        <item name="windowSplashScreenBackground">@color/splash_background</item>
        <item name="windowSplashScreenAnimatedIcon">@drawable/splash_icon</item>
        <item name="postSplashScreenTheme">@style/AppTheme</item>
    </style>
</resources>
` });
  files.push({ name: `${res}/drawable/launch_background.xml`, data: `<?xml version="1.0" encoding="utf-8"?>
<!-- Pre-Android 12 launch screen: brand colour with the mark centred. -->
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:drawable="@color/splash_background" />
    <item>
        <bitmap android:gravity="center" android:src="@drawable/splash_legacy" />
    </item>
</layer-list>
` });
  onProgress?.(0.65);

  // iOS: image set (200pt @1x/2x/3x), colour set, LaunchScreen.storyboard.
  const xc = `${root}/ios/Runner/Assets.xcassets`;
  for (const k of [1, 2, 3]) {
    files.push({ name: `${xc}/SplashIcon.imageset/splash_icon${k === 1 ? '' : `@${k}x`}.png`, data: await renderIcon(project, 200 * k, 1) });
  }
  files.push({ name: `${xc}/SplashIcon.imageset/Contents.json`, data: JSON.stringify({
    images: [1, 2, 3].map(k => ({ idiom: 'universal', filename: `splash_icon${k === 1 ? '' : `@${k}x`}.png`, scale: `${k}x` })),
    info: { author: 'xcode', version: 1 },
  }, null, 2) });
  const { r, g, b } = rgb(bg);
  files.push({ name: `${xc}/SplashBackground.colorset/Contents.json`, data: JSON.stringify({
    colors: [{ idiom: 'universal', color: { 'color-space': 'srgb', components: { red: (r / 255).toFixed(3), green: (g / 255).toFixed(3), blue: (b / 255).toFixed(3), alpha: '1.000' } } }],
    info: { author: 'xcode', version: 1 },
  }, null, 2) });
  files.push({ name: `${root}/ios/Runner/Base.lproj/LaunchScreen.storyboard`, data: IOS_STORYBOARD(bg) });
  onProgress?.(0.85);

  // A full-screen still, handy for store listings or a legacy full-bleed splash.
  const poster = new Uint8Array(await (await renderPoster(project, Math.round(project.duration * 0.7), 1080)).arrayBuffer());
  files.push({ name: `${root}/splash_poster.png`, data: poster });
  return files;
}

/** Icons for flutter_native_splash (it expects 4× images). */
export async function flutterNativeIcons(project: Project): Promise<{ icon: Uint8Array; android12: Uint8Array }> {
  return {
    icon: await renderIcon(project, 768, 0.75),
    android12: await renderIcon(project, 1152, 136 / 288),
  };
}

export const NATIVE_README = (name: string, bg: string) => `# ${name} — native launch screens

Exported from RippleOne. The OS shows this static screen while your app starts; play the animated splash
(Lottie / video / React) right after it, on the same colour (${bg}) so the hand-off is seamless.

## Android
Copy \`android/app/src/main/res/*\` into your app's \`res\` folder.

**Android 12 and newer (SplashScreen API)**
1. \`build.gradle\`: \`implementation "androidx.core:core-splashscreen:1.0.1"\`
2. \`AndroidManifest.xml\`: set \`android:theme="@style/Theme.App.Starting"\` on your launcher activity.
   In \`values/splash_theme.xml\` change \`postSplashScreenTheme\` to your app's theme.
3. In that activity: \`installSplashScreen()\` before \`super.onCreate()\`.

**Android 11 and older:** use \`@drawable/launch_background\` as the \`android:windowBackground\` of your launch theme.

## iOS
1. Drag \`ios/Runner/Assets.xcassets/SplashIcon.imageset\` and \`SplashBackground.colorset\` into your asset catalog.
2. Replace \`LaunchScreen.storyboard\` with \`ios/Runner/Base.lproj/LaunchScreen.storyboard\`
   (or set the image view to \`SplashIcon\` and the background to the \`SplashBackground\` colour).
3. Delete the app from the simulator/device once — iOS caches launch screens.

\`splash_poster.png\` is a full-screen 1080px still for store listings.
`;
