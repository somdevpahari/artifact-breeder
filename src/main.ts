import './styles.css';
import { App } from './ui/app';

const root = document.getElementById('app');
if (!root) throw new Error('Missing #app root element');
// Exposed for the automated browser tests and for poking at the lab from the console.
(window as unknown as { artifactBreeder: App }).artifactBreeder = new App(root);
