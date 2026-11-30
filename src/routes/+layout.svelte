<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { themeStore } from '#lib/stores/theme.svelte';
	import '../app.css';

	interface Props {
		children: Snippet;
	}

	let { children }: Props = $props();

	onMount(() => {
		return themeStore.hydrate();
	});
</script>

{@render children()}
