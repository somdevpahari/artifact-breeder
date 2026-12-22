import base from './playwright.config';
import { defineConfig } from '@playwright/test';
export default defineConfig({...base, webServer: undefined, use:{...base.use, channel:undefined, launchOptions:{...base.use?.launchOptions, executablePath:'/usr/bin/chromium'}}});
