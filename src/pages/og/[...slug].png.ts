import type { APIRoute, GetStaticPaths } from 'astro';
import { getCollection } from 'astro:content';
import { renderOgPng } from '../../lib/og';

export const prerender = true;

export const getStaticPaths: GetStaticPaths = async () => {
	const docs = await getCollection('docs');
	return docs.map((entry) => ({
		params: { slug: entry.id || 'index' },
		props: { title: entry.data.title },
	}));
};

export const GET: APIRoute = async ({ props }) => {
	const png = await renderOgPng(String(props.title));
	return new Response(new Uint8Array(png), {
		headers: {
			'Content-Type': 'image/png',
		},
	});
};
