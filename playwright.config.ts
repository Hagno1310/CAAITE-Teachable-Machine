import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  workers: 1, // the ML test saturates the (software) GPU; keep tests from competing for it
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    ...devices['Desktop Chrome'],
    // Headless Chromium's default GL path fails "Page.captureScreenshot" after a page used WebGL (TF.js);
    // SwiftShader via ANGLE is stable and identical locally and on CI.
    // Chromium's synthetic camera stands in for a webcam (FR-SMP-001, FR-PRV-002).
    permissions: ['camera', 'microphone'],
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
  },
  // #19: everything runs in Dark; every spec with design-gate screens (and the theme switch) also runs in Light.
  projects: [
    { name: 'dark', use: { colorScheme: 'dark' } },
    { name: 'light', use: { colorScheme: 'light' }, testMatch: /(start|flow|classes|image-project|insights|mobile|theme|webcam|autosave|compat|project-file|pose|audio|splash)\.spec\.ts/ },
  ],
  webServer: { command: 'npm run build && npm run preview', url: 'http://localhost:4173', reuseExistingServer: !process.env.CI, timeout: 120_000 },
});
