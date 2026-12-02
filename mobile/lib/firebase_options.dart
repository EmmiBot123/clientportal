import 'package:firebase_core/firebase_core.dart' show FirebaseOptions;
import 'package:flutter/foundation.dart'
    show defaultTargetPlatform, kIsWeb, TargetPlatform;

/// Firebase options for `clientpcb-44696`.
/// Re-run `flutterfire configure --project=clientpcb-44696` if you register
/// dedicated native iOS/Android app IDs in Firebase Console.
class DefaultFirebaseOptions {
  static FirebaseOptions get currentPlatform {
    if (kIsWeb) {
      return web;
    }
    switch (defaultTargetPlatform) {
      case TargetPlatform.android:
        return android;
      case TargetPlatform.iOS:
        return ios;
      case TargetPlatform.macOS:
        return ios;
      default:
        return web;
    }
  }

  static const FirebaseOptions web = FirebaseOptions(
    apiKey: 'AIzaSyDjPC40c_GGFK9s94rizX_zNZWzRLxZFaE',
    appId: '1:273083615193:web:e056b73f46e3ffb5e47bc8',
    messagingSenderId: '273083615193',
    projectId: 'clientpcb-44696',
    authDomain: 'clientpcb-44696.firebaseapp.com',
    storageBucket: 'clientpcb-44696.firebasestorage.app',
  );

  static const FirebaseOptions android = FirebaseOptions(
    apiKey: 'AIzaSyDjPC40c_GGFK9s94rizX_zNZWzRLxZFaE',
    appId: '1:273083615193:android:c33b23d35adae343e47bc8',
    messagingSenderId: '273083615193',
    projectId: 'clientpcb-44696',
    authDomain: 'clientpcb-44696.firebaseapp.com',
    storageBucket: 'clientpcb-44696.firebasestorage.app',
  );

  static const FirebaseOptions ios = FirebaseOptions(
    apiKey: 'AIzaSyDjPC40c_GGFK9s94rizX_zNZWzRLxZFaE',
    appId: '1:273083615193:ios:50e1187ec6ab92a9e47bc8',
    messagingSenderId: '273083615193',
    projectId: 'clientpcb-44696',
    authDomain: 'clientpcb-44696.firebaseapp.com',
    storageBucket: 'clientpcb-44696.firebasestorage.app',
    iosBundleId: 'com.aronlabz.aronlabzMobile',
  );
}
