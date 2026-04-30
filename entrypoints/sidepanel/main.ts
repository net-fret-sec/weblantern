import { createApp } from 'vue'
import App from './App.vue'
import 'bootstrap/dist/css/bootstrap.min.css'
import 'bootstrap-icons/font/bootstrap-icons.css'
import './style.css'
import { i18n } from '../../shared/i18n'

createApp(App).use(i18n).mount('#app')
