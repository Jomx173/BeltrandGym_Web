let installPrompt;
let installed = false;

window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    installPrompt = event;
});

window.addEventListener('appinstalled', () => {
    installPrompt = null;
    installed = true;
    document.querySelector('#install-help')?.close();
    const panel = document.querySelector('#install-panel');
    if (panel) panel.hidden = true;
});

export function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
}

export function enableInstall(panel) {
    if (installed || matchMedia('(display-mode: standalone)').matches || navigator.standalone) return;
    const button = panel.querySelector('#install-app');
    const help = document.querySelector('#install-help');
    panel.hidden = false;
    button.addEventListener('click', async () => {
        if (!installPrompt) {
            help.showModal();
            return;
        }
        const prompt = installPrompt;
        installPrompt = null;
        try { await prompt.prompt(); }
        catch { help.showModal(); }
    });
}
