import { defineConfig } from '@playwright/test';
import path from 'node:path';
import base from '../../playwright.config';
const root=path.resolve(import.meta.dirname,'../..');
export default defineConfig({...base,testDir:path.join(root,'e2e'),
  webServer:{command:'npm run preview -- --host 127.0.0.1',cwd:root,url:'http://127.0.0.1:4173',reuseExistingServer:true},
  use:{...base.use,channel:undefined,launchOptions:{...base.use?.launchOptions,executablePath:process.env.PW_SYSTEM_CHROMIUM??'/usr/bin/chromium'}}});
