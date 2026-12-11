// Native-only extras for the app, bundled into www/js/native.js by build.mjs and loaded before the
// members page script. The website never loads this file, so js/food.js only uses the native scanner
// when window.FPNative is there.
import { CapacitorBarcodeScanner } from '@capacitor/barcode-scanner';

window.FPNative = {
  scanBarcode: (options) => CapacitorBarcodeScanner.scanBarcode(options),
};
