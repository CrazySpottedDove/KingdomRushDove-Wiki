<script setup lang="ts">
import { t } from '../i18n'
</script>

<template>
  <main class="page-wrap home">
    <header class="home-intro">
      <h1>{{ t('site.title') }}</h1>
      <p>{{ t('site.subtitle') }}</p>
      <div class="download-actions" :aria-label="t('home.download.title')">
        <a class="btn btn-primary" href="https://pan.quark.cn/s/f79b8c288102?pwd=V2Ec">{{ t('home.download.link') }}</a>
        <a class="btn" href="https://gofile.io/d/KAhQNDPe">{{ t('home.download.link_gofile') }}</a>
      </div>
      <p class="download-note">{{ t('home.download.note') }}</p>
    </header>

    <div class="notice">
      {{ t('home.ipv6.before') }}
      <a href="https://krdovedownload6.crazyspotteddove.top:52000">{{ t('home.ipv6.link') }}</a>{{ t('home.ipv6.after') }}
    </div>

    <h2 class="sec">{{ t('home.index.title') }}</h2>
    <div class="nav-grid">
      <router-link class="nav-card" to="/_assets">
        <div class="icon">🎨</div>
        <div class="label">{{ t('home.card.assets') }}</div>
      </router-link>
      <router-link class="nav-card" to="/history">
        <div class="icon">📋</div>
        <div class="label">{{ t('home.card.history') }}</div>
      </router-link>
      <router-link class="nav-card" to="/plugins">
        <div class="icon">🧩</div>
        <div class="label">{{ t('home.card.plugins') }}</div>
      </router-link>
      <router-link class="nav-card" to="/challenges">
        <div class="icon">🏁</div>
        <div class="label">{{ t('home.card.challenges') }}</div>
      </router-link>
      <router-link class="nav-card" to="/wiki/plugin_guide">
        <div class="icon">📖</div>
        <div class="label">{{ t('home.card.plugin_guide') }}</div>
      </router-link>
      <router-link class="nav-card" to="/changelog">
        <div class="icon">📰</div>
        <div class="label">{{ t('home.card.changelog') }}</div>
      </router-link>
    </div>

    <h2 class="sec">{{ t('home.donate.title') }}</h2>
    <div class="donate-wrap">
      <p>{{ t('home.donate.body') }}</p>
      <img :src="'/assets/donate.jpg'" :alt="t('home.donate.alt')" />
    </div>

    <h2 class="sec">{{ t('home.faq.title') }}</h2>
    <h3>{{ t('home.faq.gpu.title') }}</h3>
    <ul>
      <li>{{ t('home.faq.gpu.symptom') }}</li>
      <li>{{ t('home.faq.gpu.reason') }}</li>
      <li>{{ t('home.faq.gpu.case') }}</li>
      <li>{{ t('home.faq.gpu.fix') }}</li>
    </ul>

    <h2 class="sec">{{ t('home.group.title') }}</h2>
    <ul class="qq-list">
      <li>{{ t('home.group.1') }}</li>
      <li>{{ t('home.group.2') }}</li>
      <li>{{ t('home.group.3.before') }} <strong>1025619048</strong>{{ t('home.group.3.after') }}</li>
    </ul>
  </main>
</template>

<style scoped>
.home { max-width: 1120px; }
.home-intro { padding-block: clamp(24px, 4vw, 56px) 20px; margin-bottom: 18px; }
.home-intro h1 { font-size: clamp(1.5rem, 4vw, 2.65rem); line-height: 1.2; letter-spacing: -.02em; }
.download-actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 16px; }
.download-actions .btn { min-height: 40px; display: inline-flex; align-items: center; }
.download-actions .btn:hover { text-decoration: none; }
.download-note { margin: 10px 0 0; max-width: 64ch; }

h2.sec {
  font-size: 1.3rem;
  border-left: 4px solid var(--accent);
  padding-left: 12px;
  margin: 36px 0 16px;
}
.nav-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin-bottom: 24px;
}
.nav-card {
  display: flex;
  align-items: center;
  gap: 10px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 8px;
  min-height: 52px;
  padding: 8px 12px;
  text-decoration: none;
}
.nav-card:hover { border-color: var(--accent); text-decoration: none; }
.nav-card .icon { font-size: 1.1rem; }
.nav-card .label { color: var(--text-strong); font-size: .88rem; font-weight: 600; }
@media (max-width: 640px) {
  .nav-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  h2.sec { margin: 24px 0 12px; }
}
.qq-list { list-style: none; padding: 0; }
.qq-list li {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 12px 16px;
  margin: 8px 0;
  font-size: 0.92rem;
}
.donate-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  margin-bottom: 40px;
}
.donate-wrap img {
  width: min(240px, 100%);
  border-radius: 12px;
  box-shadow: 0 4px 16px var(--shadow-color);
}
.donate-wrap p { color: var(--text-dim); font-size: 0.9rem; margin: 0; }
</style>
