import type { Project } from '@/types/project';

/** Flutter package: a SplashScreen widget that plays the Lottie export, then hands off to your app. */

const pascal = (s: string) => (s.replace(/[^a-zA-Z0-9]+/g, ' ').trim().split(/\s+/).map(w => w[0]?.toUpperCase() + w.slice(1)).join('') || 'App');

export function flutterFiles(project: Project, file: string, bg: string) {
  const color = `0xFF${bg.slice(1).toUpperCase()}`;
  const cls = `${pascal(project.spec?.appName ?? project.name)}Splash`;
  const dart = `// ${project.name} — animated splash screen, exported from RippleOne.
//
// pubspec.yaml:
//   dependencies:
//     lottie: ^3.1.0
//   flutter:
//     assets:
//       - assets/splash/
//
// Usage (main.dart):
//   home: ${cls}(next: (_) => const HomePage()),

import 'package:flutter/material.dart';
import 'package:lottie/lottie.dart';

class ${cls} extends StatefulWidget {
  const ${cls}({super.key, required this.next, this.onComplete});

  /// The screen to show when the splash finishes.
  final WidgetBuilder next;

  /// Optional hook (analytics, preloading). Called before navigating.
  final VoidCallback? onComplete;

  @override
  State<${cls}> createState() => _${cls}State();
}

class _${cls}State extends State<${cls}> with SingleTickerProviderStateMixin {
  late final AnimationController _controller = AnimationController(vsync: this);

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _finish() {
    if (!mounted) return;
    widget.onComplete?.call();
    Navigator.of(context).pushReplacement(
      PageRouteBuilder(
        pageBuilder: (ctx, _, __) => widget.next(ctx),
        transitionDuration: const Duration(milliseconds: 250),
        transitionsBuilder: (_, a, __, child) => FadeTransition(opacity: a, child: child),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      // Same colour as the native launch screen, so the hand-off is seamless.
      backgroundColor: const Color(${color}),
      body: SizedBox.expand(
        child: Lottie.asset(
          'assets/splash/${file}',
          controller: _controller,
          fit: BoxFit.cover,
          onLoaded: (composition) {
            _controller
              ..duration = composition.duration
              ..forward().whenComplete(_finish);
          },
        ),
      ),
    );
  }
}
`;
  const nativeYaml = `# flutter_native_splash config — run: dart run flutter_native_splash:create
# dev_dependencies:
#   flutter_native_splash: ^2.4.0
flutter_native_splash:
  color: "${bg}"
  image: assets/splash/splash_icon.png
  android_12:
    color: "${bg}"
    image: assets/splash/splash_icon_android12.png
`;
  const readme = `# ${project.name} — Flutter splash

1. Copy \`assets/splash/\` and \`lib/splash_screen.dart\` into your Flutter project.
2. \`pubspec.yaml\`:
   \`\`\`yaml
   dependencies:
     lottie: ^3.1.0
   dev_dependencies:
     flutter_native_splash: ^2.4.0
   flutter:
     assets:
       - assets/splash/
   \`\`\`
3. Native launch screen (shown by the OS before Flutter starts): copy \`flutter_native_splash.yaml\` to the
   project root and run \`dart run flutter_native_splash:create\`.
4. Show the animated splash first:
   \`\`\`dart
   MaterialApp(home: ${cls}(next: (_) => const HomePage()));
   \`\`\`

The animation is \`assets/splash/${file}\` (Lottie). It also works with lottie-android, lottie-ios and lottie-web.
`;
  return { dart, nativeYaml, readme, cls };
}
