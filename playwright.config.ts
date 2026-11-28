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
    permissions: ['camera'],
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
  },
  webServer: { command: 'npm run build && npm run preview', url: 'http://localhost:4173', reuseExistingServer: !process.env.CI, timeout: 120_000 },
});
