import {defineConfig} from '@playwright/test';
import {existsSync} from 'node:fs';
const launchOptions = process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH} : existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe') ? {channel:'chrome'} : {};
export default defineConfig({testMatch:'**/*.spec.mjs',use:{trace:'retain-on-failure',launchOptions},workers:2});
