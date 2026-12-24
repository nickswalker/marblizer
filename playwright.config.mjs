import {defineConfig} from "@playwright/test";

const baseURL = "http://127.0.0.1:4173";

export default defineConfig({
    testDir: "tests",
    use: {baseURL, viewport: {width: 1000, height: 800}},
    projects: ["chromium", "firefox", "webkit"].map(browserName => ({
        name: browserName, use: {browserName},
    })),
    webServer: {
        command: "npm run serve -- -a 127.0.0.1 -p 4173 -c-1",
        url: baseURL,
    },
});
