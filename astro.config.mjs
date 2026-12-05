// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import starlightSidebarSwipe from 'starlight-sidebar-swipe';
import starlightQuiz from 'starlight-quiz';
import starlightImageZoom from 'starlight-image-zoom';

// https://astro.build/config
export default defineConfig({
	site: 'https://docs.cloud.ce.kmitl.ac.th',
	integrations: [
		react(),
		starlight({
			title: 'CE Cloud Docs',
			description: 'Self-service cloud computing for CE KMITL students.',
			plugins: [
				starlightSidebarSwipe(),
				starlightQuiz(),
				starlightImageZoom(),
			],
			logo: {
				light: './src/assets/ce-cloud-logo-light.svg',
				dark: './src/assets/ce-cloud-logo-dark.svg',
				replacesTitle: true,
			},
			favicon: '/favicon.svg',
			social: [
				{
					icon: 'github',
					label: 'GitHub',
					href: 'https://github.com/CE-CLOUD-PLATFORM/docs.cloud.ce.kmitl.ac.th',
				},
			],
			customCss: ['./src/styles/custom.css'],
			components: {
				ThemeSelect: './src/components/ThemeToggle.astro',
			},
			head: [
				{
					tag: 'meta',
					attrs: {
						name: 'theme-color',
						content: '#f6871f',
					},
				},
				{
					tag: 'meta',
					attrs: {
						property: 'og:image',
						content: 'https://docs.cloud.ce.kmitl.ac.th/og.png',
					},
				},
				{
					tag: 'meta',
					attrs: {
						property: 'og:image:width',
						content: '1734',
					},
				},
				{
					tag: 'meta',
					attrs: {
						property: 'og:image:height',
						content: '907',
					},
				},
				{
					tag: 'meta',
					attrs: {
						property: 'og:image:alt',
						content: 'CE Cloud Docs — Self-service cloud computing for CE KMITL students.',
					},
				},
				{
					tag: 'meta',
					attrs: {
						name: 'twitter:image',
						content: 'https://docs.cloud.ce.kmitl.ac.th/og.png',
					},
				},
				{
					tag: 'meta',
					attrs: {
						name: 'twitter:image:alt',
						content: 'CE Cloud Docs — Self-service cloud computing for CE KMITL students.',
					},
				},
			],
			sidebar: [
				{
					label: 'Guides',
					items: [
						{ label: 'Quick Start', slug: 'quick-start' },
						{ label: 'VPN', slug: 'vpn' },
					],
				},
				{
					label: 'Reference',
					items: [{ autogenerate: { directory: 'reference' } }],
				},
			],
		}),
	],
	vite: {
		plugins: [tailwindcss()],
	},
});
