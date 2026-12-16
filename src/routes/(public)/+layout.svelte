<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import CartDrawer from '#lib/components/public/CartDrawer.svelte';
	import Footer from '#lib/components/public/Footer.svelte';
	import Navbar from '#lib/components/public/Navbar.svelte';
	import { rentalCart } from '#lib/stores/cart.svelte';
	import type { LayoutData } from './$types';

	interface Props {
		data: LayoutData;
		children: Snippet;
	}

	let { data, children }: Props = $props();

	onMount(() => {
		rentalCart.hydrate(data.branches, data.isAuthenticated);
	});

	$effect(() => {
		rentalCart.setAuthState(data.isAuthenticated, data.branches);
		if (data.branches.length > 0 && !rentalCart.branchId) {
			rentalCart.ensureDefaultBranch(data.branches);
		}
	});
</script>

<div class="flex min-h-screen flex-col bg-surface text-neutral-950 dark:bg-black dark:text-white">
	<Navbar
		settings={data.settings}
		branches={data.branches}
		isAuthenticated={data.isAuthenticated}
		currentUser={data.currentUser}
	/>
	<main class="flex-1">
		{@render children()}
	</main>
	<div class="print:hidden">
		<Footer
			settings={data.settings}
			branches={data.branches}
			categories={data.footerCategories}
			cmsConfig={data.cmsConfig}
		/>
		<CartDrawer />
	</div>
</div>
