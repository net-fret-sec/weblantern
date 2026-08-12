import { createApp } from 'vue';
import 'bootstrap/dist/css/bootstrap.min.css';
import 'bootstrap-icons/font/bootstrap-icons.css';
import './style.css';
import App from './App.vue';
import { i18n } from '../../shared/i18n';

const root = document.getElementById('app')
if (!root) throw new Error('Racine #app introuvable')
root.replaceChildren()
createApp(App).use(i18n).mount(root);
