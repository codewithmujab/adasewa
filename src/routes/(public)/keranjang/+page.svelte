<script lang="ts">
	import { rentalCart } from '#lib/stores/cart.svelte';
	import { formatRupiah } from '#lib/utils/catalog';
	import { addDaysIsoDate, formatDateId, getTodayIsoDate } from '#lib/utils/orders';
	import type { PageData } from './$types';

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();
	const today = getTodayIsoDate();

	let activeBranch = $derived(
		data.branches.find((b) => b.id === rentalCart.branchId) ?? data.branches[0] ?? null
	);

	function applyQuickDays(days: number): void {
		const start = rentalCart.startDate || addDaysIsoDate(today, 1);
		const end = addDaysIsoDate(start, days - 1);
		rentalCart.setDates(start, end);
	}
</script>

<svelte:head>
	<title>Keranjang Sewa — {data.settings.companyName}</title>
</svelte:head>

<section class="bg-surface py-10 pb-24 sm:py-14 dark:bg-black">
	<div class="mx-auto max-w-6xl px-6">
		<div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
			<div>
				<span
					class="inline-flex rounded-full border border-neutral-200 bg-white px-3.5 py-1 text-xs font-bold tracking-wide text-neutral-600 uppercase dark:border-white/15 dark:bg-white/[0.06] dark:text-neutral-300"
				>
					Langkah 1 dari 2
				</span>
				<h1
					class="mt-3 text-2xl font-bold tracking-tight text-neutral-950 sm:text-3xl dark:text-white"
				>
					Keranjang Sewa Anda
				</h1>
				<p class="mt-2 text-sm text-neutral-500 dark:text-neutral-400">
					Tambahkan beberapa barang sekaligus dan atur tanggal sewa untuk melihat estimasi biaya
					secara transparan sebelum checkout.
				</p>
			</div>

			<a
				href="/katalog"
				class="inline-flex items-center gap-1.5 rounded-full border border-neutral-300 bg-white px-5 py-2.5 text-sm font-bold text-neutral-900 transition hover:border-neutral-950 hover:bg-neutral-950 hover:text-white dark:border-white/20 dark:bg-white/[0.06] dark:text-white dark:hover:border-white dark:hover:bg-white dark:hover:text-black"
			>
				+ Tambah Barang Lainnya
			</a>
		</div>

		{#if data.branches.length > 0}
			<div
				class="mt-7 flex flex-col justify-between gap-4 rounded-[2rem] border border-emerald-200 bg-emerald-50 p-5 sm:flex-row sm:items-center sm:px-6 dark:border-emerald-400/25 dark:bg-emerald-400/10"
			>
				<div>
					<p class="text-xs font-bold tracking-wider text-emerald-700 uppercase dark:text-emerald-300">
						📍 Cabang Penyewaan Aktif
					</p>
					<p class="mt-0.5 text-base font-semibold text-neutral-950 dark:text-white">
						{activeBranch?.name ?? 'Belum dipilih'}
					</p>
					{#if activeBranch}
						<p class="mt-0.5 text-xs text-neutral-600 dark:text-neutral-300">
							{activeBranch.address} · WA CS:
							<strong class="text-neutral-950 dark:text-white">{activeBranch.phone}</strong>
						</p>
					{/if}
				</div>
				<div class="flex flex-wrap gap-2">
					{#each data.branches as branch (branch.id)}
						<button
							type="button"
							onclick={() => rentalCart.selectBranch(branch)}
							class="rounded-full px-4 py-2 text-xs font-bold transition {activeBranch?.id ===
							branch.id
								? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
								: 'border border-neutral-300 bg-white text-neutral-700 hover:border-neutral-950 hover:text-neutral-950 dark:border-white/20 dark:bg-black/60 dark:text-neutral-200 dark:hover:border-white dark:hover:text-white'}"
						>
							{branch.name}
						</button>
					{/each}
				</div>
			</div>
		{/if}

		{#if rentalCart.items.length > 0}
			<div class="mt-8 grid gap-8 lg:grid-cols-12">
				<!-- Kiri: Tanggal Sewa & Daftar Item -->
				<div class="space-y-6 lg:col-span-8">
					<!-- Card Jadwal Pemakaian -->
					<div
						class="rounded-[2rem] border border-neutral-200/90 bg-white p-6 shadow-sm sm:p-7 dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
					>
						<div class="flex flex-wrap items-center justify-between gap-3">
							<div>
								<h2 class="text-base font-bold text-neutral-950 dark:text-white">
									Jadwal Pemakaian &amp; Pengembalian
								</h2>
								<p class="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
									Durasi otomatis menghitung estimasi biaya seluruh barang di keranjang.
								</p>
							</div>
							<span
								class="rounded-full bg-neutral-950 px-4 py-1 text-xs font-semibold text-white dark:bg-white dark:text-black"
							>
								Durasi {rentalCart.durationDays} Hari
							</span>
						</div>

						<div class="mt-5 grid gap-4 sm:grid-cols-2">
							<div>
								<label
									for="cart-start"
									class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300"
								>
									Mulai Tanggal Pemakaian
								</label>
								<input
									id="cart-start"
									type="date"
									min={today}
									value={rentalCart.startDate}
									onchange={(e) => rentalCart.setDates(e.currentTarget.value, rentalCart.endDate)}
									class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-3 text-sm font-semibold text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:[color-scheme:dark] dark:focus:border-white"
								/>
							</div>
							<div>
								<label
									for="cart-end"
									class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300"
								>
									Sampai Tanggal (Jatuh Tempo Kembali)
								</label>
								<input
									id="cart-end"
									type="date"
									min={rentalCart.startDate || today}
									value={rentalCart.endDate}
									onchange={(e) => rentalCart.setDates(rentalCart.startDate, e.currentTarget.value)}
									class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-3 text-sm font-semibold text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:[color-scheme:dark] dark:focus:border-white"
								/>
							</div>
						</div>

						<div class="mt-4 flex flex-wrap items-center gap-2">
							<span class="text-xs font-medium text-neutral-500 dark:text-neutral-400"
								>Durasi cepat:</span
							>
							{#each [1, 2, 3, 7] as preset (preset)}
								{@const tooShort = preset < rentalCart.requiredMinDurationDays}
								<button
									type="button"
									disabled={tooShort}
									onclick={() => applyQuickDays(preset)}
									class="rounded-full border px-3.5 py-1.5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-40 {rentalCart.durationDays ===
									preset
										? 'border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-black'
										: 'border-neutral-300 bg-white text-neutral-700 hover:border-neutral-950 hover:text-neutral-950 dark:border-white/20 dark:bg-black dark:text-neutral-300 dark:hover:border-white/50 dark:hover:text-white'}"
								>
									{preset === 7 ? '7 Hari (Mingguan)' : `${preset} Hari`}
								</button>
							{/each}
						</div>

						{#if rentalCart.requiredMinDurationDays > 1}
							<p class="mt-3 text-xs font-medium text-amber-700 dark:text-amber-300">
								Catatan: Keranjang memuat barang dengan minimal sewa
								<strong>{rentalCart.requiredMinDurationDays} hari</strong>, sehingga durasi
								otomatis disesuaikan.
							</p>
						{/if}
					</div>

					<!-- List Barang di Keranjang -->
					<div class="space-y-4">
						{#each rentalCart.items as item (item.key)}
							<div
								class="flex flex-col justify-between gap-4 rounded-[2rem] border border-neutral-200/90 bg-white p-5 shadow-sm transition hover:border-neutral-400 sm:flex-row sm:items-center dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none dark:hover:border-white/30"
							>
								<div class="flex items-start gap-4">
									{#if item.imageUrl}
										<img
											src={item.imageUrl}
											alt={item.name}
											class="h-16 w-20 shrink-0 rounded-2xl border border-neutral-200/80 object-cover dark:border-white/10"
										/>
									{:else}
										<div
											class="flex h-16 w-20 shrink-0 items-center justify-center rounded-2xl border border-neutral-200/80 bg-surface text-xs font-bold text-neutral-500 dark:border-white/10 dark:bg-black"
										>
											UNIT
										</div>
									{/if}

									<div class="min-w-0">
										<p class="text-sm font-medium text-neutral-500 dark:text-neutral-400">
											{item.categoryName}
										</p>
										<a
											href={`/katalog/${item.slug}`}
											class="mt-0.5 block text-base font-bold text-neutral-950 hover:underline dark:text-white"
										>
											{item.name}
										</a>
										<div class="mt-1.5 flex flex-wrap items-center gap-2">
											{#if item.variant}
												<span
													class="rounded-full border border-neutral-200 bg-surface px-2.5 py-0.5 text-xs font-semibold text-neutral-700 dark:border-white/15 dark:bg-white/10 dark:text-neutral-200"
												>
													Varian: {item.variant}
												</span>
											{/if}
											<span class="text-xs text-neutral-500 dark:text-neutral-400">
												{formatRupiah(item.pricePerDay)} / {item.unitLabel}
											</span>
										</div>
									</div>
								</div>

								<div
									class="flex items-center justify-between gap-5 border-t border-neutral-200/80 pt-3 sm:border-t-0 sm:pt-0 dark:border-white/10"
								>
									<div
										class="inline-flex items-center rounded-full border border-neutral-300 bg-white dark:border-white/20 dark:bg-black"
									>
										<button
											type="button"
											onclick={() => rentalCart.updateQuantity(item.key, item.quantity - 1)}
											aria-label="Kurangi jumlah"
											class="px-3.5 py-1.5 text-sm font-bold text-neutral-600 hover:text-neutral-950 dark:text-neutral-300 dark:hover:text-white"
										>
											−
										</button>
										<span class="min-w-8 text-center text-sm font-bold text-neutral-950 dark:text-white">
											{item.quantity}
										</span>
										<button
											type="button"
											onclick={() => rentalCart.updateQuantity(item.key, item.quantity + 1)}
											aria-label="Tambah jumlah"
											class="px-3.5 py-1.5 text-sm font-bold text-neutral-600 hover:text-neutral-950 dark:text-neutral-300 dark:hover:text-white"
										>
											+
										</button>
									</div>

									<div class="min-w-[120px] text-right">
										<p class="text-sm font-semibold text-neutral-950 dark:text-white">
											{formatRupiah(item.pricePerDay * item.quantity * rentalCart.durationDays)}
										</p>
										<p class="text-xs text-neutral-500 dark:text-neutral-400">
											{item.quantity} unit × {rentalCart.durationDays} hari
										</p>
										<button
											type="button"
											onclick={() => rentalCart.removeItem(item.key)}
											class="mt-1 text-xs font-semibold text-red-600 hover:underline dark:text-red-400"
										>
											Hapus
										</button>
									</div>
								</div>
							</div>
						{/each}
					</div>
				</div>

				<!-- Kanan: Ringkasan Biaya -->
				<aside class="lg:col-span-4">
					<div
						class="sticky top-24 rounded-[2.25rem] border-2 border-neutral-300 bg-white p-6 shadow-xl shadow-neutral-950/[0.05] dark:border-white/20 dark:bg-[#0d0d11] dark:shadow-2xl dark:shadow-black"
					>
						<h2 class="text-base font-bold text-neutral-950 dark:text-white">
							Ringkasan Estimasi Biaya
						</h2>

						<dl class="mt-5 space-y-3 text-sm">
							{#if activeBranch}
								<div class="flex justify-between text-neutral-500 dark:text-neutral-400">
									<dt>Cabang Kios</dt>
									<dd class="font-bold text-emerald-700 dark:text-emerald-300">
										{activeBranch.name}
									</dd>
								</div>
							{/if}
							<div class="flex justify-between text-neutral-500 dark:text-neutral-400">
								<dt>Periode Sewa</dt>
								<dd class="font-semibold text-neutral-950 dark:text-white">
									{formatDateId(rentalCart.startDate)} – {formatDateId(rentalCart.endDate)}
								</dd>
							</div>
							<div class="flex justify-between text-neutral-500 dark:text-neutral-400">
								<dt>Durasi</dt>
								<dd class="font-semibold text-neutral-950 dark:text-white">
									{rentalCart.durationDays} hari
								</dd>
							</div>
							<div class="flex justify-between text-neutral-500 dark:text-neutral-400">
								<dt>Total Barang</dt>
								<dd class="font-semibold text-neutral-950 dark:text-white">
									{rentalCart.distinctCount} jenis ({rentalCart.totalUnits} unit)
								</dd>
							</div>
							<div class="flex justify-between text-neutral-500 dark:text-neutral-400">
								<dt>Tarif per Hari</dt>
								<dd class="font-semibold text-neutral-950 dark:text-white">
									{formatRupiah(rentalCart.subtotalPerDay)}
								</dd>
							</div>
							<div class="flex justify-between text-neutral-500 dark:text-neutral-400">
								<dt>Ongkir Delivery</dt>
								<dd class="text-right text-xs font-semibold text-emerald-700 dark:text-emerald-300">
									Rp 0 (Kios) / dihitung saat Checkout
								</dd>
							</div>
						</dl>

						<div
							class="mt-5 flex items-baseline justify-between border-t border-neutral-200 pt-5 dark:border-white/15"
						>
							<span class="text-sm font-bold text-neutral-600 dark:text-neutral-300"
								>Estimasi Subtotal</span
							>
							<span class="text-2xl font-bold text-neutral-950 dark:text-white">
								{formatRupiah(rentalCart.estimatedSubtotal)}
							</span>
						</div>

						{#if rentalCart.hasDepositItems}
							<p
								class="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-800 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-200"
							>
								Keranjang memuat unit bernilai tinggi / skala event. Verifikasi identitas &amp;
								ketentuan jaminan akan dikonfirmasi oleh tim kami.
							</p>
						{/if}

						<a
							href="/checkout"
							class="mt-6 flex w-full items-center justify-center rounded-full bg-neutral-950 px-6 py-4 text-sm font-semibold text-white transition hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
						>
							Lanjut ke Checkout &amp; Pembayaran →
						</a>

						{#if !data.isAuthenticated}
							<p class="mt-3.5 text-center text-sm leading-relaxed text-neutral-500 dark:text-neutral-400">
								Belum login? Anda akan diminta
								<strong class="text-neutral-950 dark:text-white">daftar atau masuk</strong>
								di halaman Checkout agar transaksi &amp; jadwal pengembalian tercatat di dashboard
								Anda.
							</p>
						{/if}
					</div>
				</aside>
			</div>
		{:else}
			<div
				class="mt-10 rounded-[2.5rem] border border-neutral-200/90 bg-white p-14 text-center shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
			>
				<h2 class="text-xl font-bold text-neutral-950 dark:text-white">
					Keranjang sewa Anda masih kosong
				</h2>
				<p class="mx-auto mt-2 max-w-md text-sm text-neutral-500 dark:text-neutral-400">
					Jelajahi berbagai unit barang pilihan kami dan tambahkan barang yang Anda butuhkan ke
					keranjang untuk melihat rincian total biaya secara langsung.
				</p>
				<a
					href="/katalog"
					class="mt-7 inline-flex items-center justify-center rounded-full bg-neutral-950 px-8 py-3.5 text-sm font-bold text-white transition hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
				>
					Jelajahi Katalog Barang →
				</a>
			</div>
		{/if}
	</div>
</section>
