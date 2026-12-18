<script lang="ts">
	import { page } from '$app/state';
	import Modal from '#lib/components/ui/Modal.svelte';
	import Toast from '#lib/components/ui/Toast.svelte';
	import type { ApiResponse } from '#lib/types/api';
	import { formatRupiah } from '#lib/utils/catalog';
	import { resolvePointRules } from '#lib/utils/cms';
	import {
		buildCustomerWhatsAppUrl,
		formatDateId,
		formatDateTimeId,
		getOrderStatusMeta,
		getPaymentDestinationInfo,
		getPaymentMethodInfo,
		getPaymentProviderLabel,
		getPaymentStatusMeta
	} from '#lib/utils/orders';
	import { calculateEarnedPoints } from '#lib/utils/points';
	import type { AdminOrderWithItems } from './+page.server';
	import type { PageData } from './$types';

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	let orders = $state<AdminOrderWithItems[]>([]);
	let search = $state('');
	let branchFilter = $state<string>('all');
	type OrderStatusTab =
		| 'all'
		| 'needs_verification'
		| 'waiting_verification'
		| 'pending_payment'
		| 'active_rental'
		| 'return_requested'
		| 'returned';
	let statusTab = $state<OrderStatusTab>('all');

	// Modal cepat: Cek & Verifikasi Pembayaran WhatsApp
	let verifyingOrder = $state<AdminOrderWithItems | null>(null);
	let verifyNote = $state('');
	let verifyingAction = $state<'approve' | 'reject' | null>(null);

	// Modal lengkap: Kelola & Pengembalian
	let selectedOrder = $state<AdminOrderWithItems | null>(null);
	let editOrderStatus = $state('pending_payment');
	let editPaymentStatus = $state('unpaid');
	let editPaymentProofNote = $state('');
	let editDeliveryFee = $state(0);
	let editDepositAmount = $state(0);
	let editLateFee = $state(0);
	let editPointsToAward = $state(0);
	let editReturnCondition = $state<string>('');
	let editReturnNotes = $state('');
	let pointRules = $derived(resolvePointRules(data.settings));
	let editItemReturns = $state<
		Array<{
			orderItemId: string;
			itemName: string;
			variant: string | null;
			quantity: number;
			returnedQty: number;
			returnCondition: 'pending' | 'good' | 'damaged';
		}>
	>([]);

	let saving = $state(false);
	let toastMessage = $state<string | null>(null);
	let toastVariant = $state<'success' | 'error' | 'info'>('success');

	$effect(() => {
		orders = data.orders;
	});

	$effect(() => {
		const tabParam = page.url.searchParams.get('tab');
		if (
			tabParam === 'needs_verification' ||
			tabParam === 'waiting_verification' ||
			tabParam === 'pending_payment' ||
			tabParam === 'active_rental' ||
			tabParam === 'return_requested' ||
			tabParam === 'returned'
		) {
			statusTab = tabParam;
		}
	});

	function needsPaymentVerification(order: AdminOrderWithItems): boolean {
		return (
			order.orderStatus !== 'cancelled' &&
			(order.paymentStatus === 'unpaid' ||
				order.paymentStatus === 'waiting_verification' ||
				order.paymentStatus === 'failed')
		);
	}

	let branchScopedOrders = $derived(
		branchFilter === 'all' ? orders : orders.filter((o) => o.branchId === branchFilter)
	);

	let counts = $derived({
		all: branchScopedOrders.length,
		needsVerify: branchScopedOrders.filter((o) => needsPaymentVerification(o)).length,
		waitingVerify: branchScopedOrders.filter(
			(o) => o.orderStatus !== 'cancelled' && o.paymentStatus === 'waiting_verification'
		).length,
		active: branchScopedOrders.filter(
			(o) => o.orderStatus === 'active_rental' || o.orderStatus === 'confirmed'
		).length,
		returnReq: branchScopedOrders.filter((o) => o.orderStatus === 'return_requested').length,
		returned: branchScopedOrders.filter((o) => o.orderStatus === 'returned').length
	});

	let filteredOrders = $derived.by(() => {
		const q = search.trim().toLowerCase();
		return branchScopedOrders.filter((order) => {
			if (statusTab === 'needs_verification' && !needsPaymentVerification(order)) return false;
			if (statusTab === 'pending_payment' && order.orderStatus !== 'pending_payment') return false;
			if (
				statusTab === 'waiting_verification' &&
				(order.orderStatus === 'cancelled' || order.paymentStatus !== 'waiting_verification')
			) {
				return false;
			}
			if (
				statusTab === 'active_rental' &&
				order.orderStatus !== 'active_rental' &&
				order.orderStatus !== 'confirmed'
			) {
				return false;
			}
			if (statusTab === 'return_requested' && order.orderStatus !== 'return_requested')
				return false;
			if (statusTab === 'returned' && order.orderStatus !== 'returned') return false;

			if (!q) return true;
			return (
				order.orderCode.toLowerCase().includes(q) ||
				order.customerName.toLowerCase().includes(q) ||
				order.customerPhone.toLowerCase().includes(q) ||
				order.customerEmail.toLowerCase().includes(q)
			);
		});
	});

	function showToast(message: string, variant: 'success' | 'error' | 'info' = 'success'): void {
		toastVariant = variant;
		toastMessage = message;
	}

	function openVerifyModal(order: AdminOrderWithItems): void {
		verifyingOrder = order;
		verifyNote = order.paymentProofNote ?? '';
	}

	async function handleVerifyDecision(decision: 'approve' | 'reject'): Promise<void> {
		if (!verifyingOrder) return;
		verifyingAction = decision;

		const targetOrder = verifyingOrder;
		const payload =
			decision === 'approve'
				? {
						paymentStatus: 'paid',
						orderStatus:
							targetOrder.orderStatus === 'pending_payment'
								? 'confirmed'
								: targetOrder.orderStatus,
						paymentProofNote:
							verifyNote.trim() ||
							targetOrder.paymentProofNote ||
							'Pembayaran diverifikasi LUNAS oleh admin melalui bukti WhatsApp.'
					}
				: {
						paymentStatus: 'failed',
						paymentProofNote:
							verifyNote.trim() ||
							'Bukti pembayaran di WhatsApp belum sesuai / belum jelas. Mohon kirim ulang bukti transfer.'
					};

		try {
			const response = await fetch(`/api/orders/${targetOrder.id}`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(payload)
			});
			const result = (await response.json()) as ApiResponse<AdminOrderWithItems>;
			if (!response.ok || !result.success || !result.data) {
				showToast(result.message || 'Gagal memperbarui status verifikasi pembayaran.', 'error');
				return;
			}

			const updated = result.data;
			orders = orders.map((row) => (row.id === updated.id ? updated : row));
			verifyingOrder = null;
			showToast(
				decision === 'approve'
					? `Pembayaran ${updated.orderCode} diverifikasi LUNAS & pesanan dikonfirmasi!`
					: `Status pembayaran ${updated.orderCode} ditandai perlu bukti ulang.`,
				decision === 'approve' ? 'success' : 'info'
			);
		} catch {
			showToast('Gangguan jaringan saat memverifikasi pembayaran.', 'error');
		} finally {
			verifyingAction = null;
		}
	}

	function openManageModal(order: AdminOrderWithItems): void {
		selectedOrder = order;
		editOrderStatus = order.orderStatus;
		editPaymentStatus = order.paymentStatus;
		editPaymentProofNote = order.paymentProofNote ?? '';
		editDeliveryFee = order.deliveryFee;
		editDepositAmount = order.depositAmount;
		editLateFee = order.lateFee;
		editReturnCondition = order.returnCondition ?? '';
		editPointsToAward = order.pointsAwardedAt
			? order.pointsEarned
			: calculateEarnedPoints(order.subtotalAmount, order.returnCondition, pointRules);
		editReturnNotes = order.returnNotes ?? '';
		editItemReturns = order.items.map((line) => ({
			orderItemId: line.id,
			itemName: line.itemName,
			variant: line.variant,
			quantity: line.quantity,
			returnedQty: line.returnedQty,
			returnCondition:
				line.returnCondition === 'good' || line.returnCondition === 'damaged'
					? line.returnCondition
					: 'pending'
		}));
	}

	function markAllItemsReturnedGood(): void {
		editOrderStatus = 'returned';
		editReturnCondition = 'good';
		if (selectedOrder && !selectedOrder.pointsAwardedAt) {
			editPointsToAward = calculateEarnedPoints(selectedOrder.subtotalAmount, 'good', pointRules);
		}
		editItemReturns = editItemReturns.map((row) => ({
			...row,
			returnedQty: row.quantity,
			returnCondition: 'good'
		}));
	}

	async function handleSaveOrder(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (!selectedOrder) return;
		saving = true;

		try {
			const response = await fetch(`/api/orders/${selectedOrder.id}`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					orderStatus: editOrderStatus,
					paymentStatus: editPaymentStatus,
					paymentProofNote: editPaymentProofNote.trim() || null,
					deliveryFee: Math.max(0, Math.trunc(Number(editDeliveryFee) || 0)),
					depositAmount: Math.max(0, Math.trunc(Number(editDepositAmount) || 0)),
					lateFee: Math.max(0, Math.trunc(Number(editLateFee) || 0)),
					pointsToAward: selectedOrder.pointsAwardedAt
						? undefined
						: Math.max(0, Math.trunc(Number(editPointsToAward) || 0)),
					returnCondition: editReturnCondition || null,
					returnNotes: editReturnNotes.trim() || null,
					itemReturns: editItemReturns.map((row) => ({
						orderItemId: row.orderItemId,
						returnedQty: Math.max(0, Math.min(row.quantity, Math.trunc(Number(row.returnedQty) || 0))),
						returnCondition: row.returnCondition
					}))
				})
			});

			const result = (await response.json()) as ApiResponse<AdminOrderWithItems>;
			if (!response.ok || !result.success || !result.data) {
				showToast(result.message || 'Gagal memperbarui transaksi.', 'error');
				return;
			}

			const updated = result.data;
			orders = orders.map((row) => (row.id === updated.id ? updated : row));
			selectedOrder = null;
			showToast(result.message || `Transaksi ${updated.orderCode} berhasil diperbarui.`);
		} catch {
			showToast('Gangguan jaringan saat menyimpan perubahan transaksi.', 'error');
		} finally {
			saving = false;
		}
	}
</script>

<svelte:head>
	<title>Transaksi &amp; Pengembalian — Admin {data.companyName}</title>
</svelte:head>

<div class="space-y-6">
	<header class="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
		<div>
			<span
				class="inline-flex rounded-full border border-neutral-200 bg-white px-3 py-1 text-xs font-bold tracking-wide text-neutral-600 uppercase dark:border-white/15 dark:bg-white/[0.06] dark:text-neutral-300"
			>
				{data.isSuperAdmin
					? 'Operasional Sewa · Semua Cabang'
					: `Operasional Sewa · ${data.assignedBranch?.name ?? 'Cabang'}`}
			</span>
			<h1 class="mt-3 text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
				Transaksi &amp; Pengembalian
			</h1>
			<p class="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
				{#if data.isSuperAdmin}
					Verifikasi pembayaran, pantau transaksi seluruh cabang, dan catat pengembalian unit.
				{:else}
					Khusus transaksi {data.assignedBranch?.name ?? 'cabang Anda'} — data cabang lain terpisah
					secara otomatis.
				{/if}
			</p>
		</div>

		{#if data.isSuperAdmin && data.branches.length > 0}
			<div class="flex flex-wrap gap-1.5">
				<button
					type="button"
					onclick={() => (branchFilter = 'all')}
					class="rounded-full px-4 py-1.5 text-xs font-bold transition {branchFilter === 'all'
						? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
						: 'border border-neutral-200 bg-white text-neutral-700 hover:border-neutral-950 hover:text-neutral-950 dark:border-white/20 dark:bg-[#0c0c0f] dark:text-neutral-300 dark:hover:border-white dark:hover:text-white'}"
				>
					Semua Cabang ({orders.length})
				</button>
				{#each data.branches as br (br.id)}
					<button
						type="button"
						onclick={() => (branchFilter = br.id)}
						class="rounded-full px-4 py-1.5 text-xs font-bold transition {branchFilter === br.id
							? 'bg-emerald-600 text-white dark:bg-emerald-400 dark:text-black'
							: 'border border-neutral-200 bg-white text-neutral-700 hover:border-neutral-950 hover:text-neutral-950 dark:border-white/20 dark:bg-[#0c0c0f] dark:text-neutral-300 dark:hover:border-white dark:hover:text-white'}"
					>
						📍 {br.name} ({orders.filter((o) => o.branchId === br.id).length})
					</button>
				{/each}
			</div>
		{/if}
	</header>

	<!-- Stats -->
	<div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
		<div
			class="rounded-[2rem] border border-neutral-200/90 bg-white p-5 shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
		>
			<p class="text-sm font-medium text-neutral-500 dark:text-neutral-400">Total Transaksi</p>
			<p class="mt-2 text-2xl font-bold text-neutral-950 dark:text-white">{counts.all}</p>
		</div>
		<button
			type="button"
			onclick={() => (statusTab = 'needs_verification')}
			class="rounded-[2rem] border p-5 text-left shadow-sm transition dark:shadow-none {counts.needsVerify >
			0
				? 'border-emerald-300 bg-emerald-50 hover:border-emerald-500 dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:hover:border-emerald-300'
				: 'border-neutral-200/90 bg-white hover:border-neutral-400 dark:border-white/15 dark:bg-[#0c0c0f] dark:hover:border-white/35'}"
		>
			<p class="text-sm font-medium text-neutral-600 dark:text-neutral-300">
				Perlu Verifikasi Bayar
			</p>
			<p class="mt-2 text-2xl font-bold text-emerald-700 dark:text-emerald-300">
				{counts.needsVerify}
			</p>
			<p class="mt-0.5 text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
				{counts.waitingVerify} sudah konfirmasi kirim WA
			</p>
		</button>
		<div
			class="rounded-[2rem] border border-neutral-200/90 bg-white p-5 shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
		>
			<p class="text-sm font-medium text-neutral-500 dark:text-neutral-400">Sedang Disewa</p>
			<p class="mt-2 text-2xl font-bold text-indigo-700 dark:text-indigo-400">{counts.active}</p>
		</div>
		<div
			class="rounded-[2rem] border border-neutral-200/90 bg-white p-5 shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
		>
			<p class="text-sm font-medium text-neutral-500 dark:text-neutral-400">
				Ajukan Kembali / Selesai
			</p>
			<p class="mt-2 text-2xl font-bold text-emerald-700 dark:text-emerald-400">
				{counts.returnReq} / {counts.returned}
			</p>
		</div>
	</div>

	<!-- Search & Filter -->
	<div
		class="flex flex-col gap-3 rounded-[2rem] border border-neutral-200/90 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
	>
		<input
			type="search"
			bind:value={search}
			placeholder="Cari kode pesanan, nama pemesan, atau No HP..."
			class="w-full rounded-full border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none lg:max-w-xs dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
		/>

		<div class="flex flex-wrap gap-1.5">
			{#each [
				{ id: 'all', label: 'Semua' },
				{ id: 'needs_verification', label: `Perlu Verifikasi (${counts.needsVerify})` },
				{ id: 'waiting_verification', label: 'Sudah Kirim Bukti WA' },
				{ id: 'pending_payment', label: 'Belum Bayar' },
				{ id: 'active_rental', label: 'Aktif / Disewa' },
				{ id: 'return_requested', label: 'Ajukan Kembali' },
				{ id: 'returned', label: 'Selesai' }
			] as tab (tab.id)}
				<button
					type="button"
					onclick={() => (statusTab = tab.id as OrderStatusTab)}
					class="rounded-full px-3.5 py-1.5 text-xs font-bold transition {statusTab === tab.id
						? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
						: 'border border-neutral-200 bg-surface text-neutral-600 hover:border-neutral-400 hover:text-neutral-950 dark:border-white/15 dark:bg-black dark:text-neutral-300 dark:hover:border-white/40 dark:hover:text-white'}"
				>
					{tab.label}
				</button>
			{/each}
		</div>
	</div>

	<!-- Table -->
	{#if filteredOrders.length > 0}
		<div
			class="overflow-hidden rounded-[2rem] border border-neutral-200/90 bg-white shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
		>
			<div class="overflow-x-auto">
				<table class="w-full text-left text-sm">
					<thead
						class="border-b border-neutral-200/80 bg-surface text-xs text-neutral-600 dark:border-white/10 dark:bg-black/60 dark:text-neutral-400"
					>
						<tr>
							<th class="px-5 py-3.5 font-semibold">Kode &amp; Pemesan</th>
							<th class="px-4 py-3.5 font-semibold">Jadwal Sewa / Kembali</th>
							<th class="px-4 py-3.5 font-semibold">Total &amp; Pembayaran</th>
							<th class="px-4 py-3.5 font-semibold">Status Sewa</th>
							<th class="px-5 py-3.5 text-right font-semibold">Aksi</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-neutral-200/80 dark:divide-white/10">
						{#each filteredOrders as order (order.id)}
							{@const orderMeta = getOrderStatusMeta(order.orderStatus)}
							{@const payMeta = getPaymentStatusMeta(order.paymentStatus)}
							{@const payMethodRow = getPaymentMethodInfo(order.paymentMethod)}
							{@const canVerifyNow = needsPaymentVerification(order)}
							<tr class="transition hover:bg-surface/80 dark:hover:bg-white/[0.03]">
								<td class="px-5 py-4">
									<div class="flex flex-wrap items-center gap-1.5">
										<p class="font-mono text-xs font-semibold text-neutral-950 dark:text-white">
											{order.orderCode}
										</p>
										{#if order.branchName}
											<span
												class="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-300"
											>
												{order.branchName}
											</span>
										{/if}
									</div>
									<p class="mt-0.5 font-bold text-neutral-900 dark:text-neutral-100">
										{order.customerName}
									</p>
									<p class="text-xs text-neutral-500 dark:text-neutral-400">
										{order.customerPhone} · {order.items.length} jenis barang
									</p>
								</td>
								<td class="px-4 py-4 text-xs text-neutral-600 dark:text-neutral-300">
									<p class="font-bold text-neutral-950 dark:text-white">
										{formatDateId(order.startDate)} – {formatDateId(order.endDate)}
									</p>
									<p class="text-neutral-500 dark:text-neutral-400">
										{order.durationDays} hari ·
										{order.deliveryMethod === 'delivery'
											? (order.deliveryRegion ?? 'Delivery')
											: 'Ambil di Kios'}
									</p>
								</td>
								<td class="px-4 py-4">
									<p class="text-xs font-semibold text-neutral-950 dark:text-white">
										{formatRupiah(order.totalAmount)}
									</p>
									<span
										class="mt-1 inline-block rounded-full border px-2.5 py-0.5 text-xs font-bold {payMeta.badgeClass}"
									>
										{payMeta.label}
									</span>
									<p class="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
										{payMethodRow.label}
									</p>
								</td>
								<td class="px-4 py-4">
									<span
										class="inline-block rounded-full border px-2.5 py-0.5 text-xs font-bold {orderMeta.badgeClass}"
									>
										{orderMeta.label}
									</span>
									{#if order.returnedAt}
										<p class="mt-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
											Kembali: {formatDateId(order.returnedAt)}
											{#if order.pointsEarned > 0}
												· ★ +{order.pointsEarned} Poin
											{/if}
										</p>
									{/if}
								</td>
								<td class="px-5 py-4 text-right">
									<div class="inline-flex flex-wrap items-center justify-end gap-1.5">
										{#if canVerifyNow}
											<button
												type="button"
												onclick={() => openVerifyModal(order)}
												class="rounded-full bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700 dark:bg-emerald-400 dark:text-black dark:hover:bg-emerald-300"
											>
												✓ Verifikasi Bayar
											</button>
										{/if}
										<a
											href={`/invoice/${order.orderCode}`}
											target="_blank"
											rel="noopener noreferrer"
											class="rounded-full border border-neutral-300 bg-white px-3.5 py-1.5 text-xs font-bold text-neutral-700 transition hover:border-neutral-950 hover:text-neutral-950 dark:border-white/20 dark:bg-black dark:text-neutral-200 dark:hover:border-white dark:hover:text-white"
										>
											Invoice
										</a>
										<button
											type="button"
											onclick={() => openManageModal(order)}
											class="rounded-full bg-neutral-950 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
										>
											Kelola &amp; Kembali
										</button>
									</div>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</div>
	{:else}
		<div
			class="rounded-[2.25rem] border border-neutral-200/90 bg-white p-14 text-center shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
		>
			<p class="text-sm text-neutral-500 dark:text-neutral-400">
				Belum ada transaksi penyewaan yang sesuai filter.
			</p>
		</div>
	{/if}
</div>

<!-- Modal Cek & Verifikasi Pembayaran WhatsApp -->
<Modal
	open={Boolean(verifyingOrder)}
	title={verifyingOrder ? `Verifikasi Pembayaran ${verifyingOrder.orderCode}` : 'Verifikasi Pembayaran'}
	subtitle="Cocokkan data pembayaran berikut dengan bukti transfer yang dilampirkan pemesan di WhatsApp."
	onClose={() => (verifyingOrder = null)}
>
	{#if verifyingOrder}
		{@const vPayMethod = getPaymentMethodInfo(verifyingOrder.paymentMethod)}
		{@const vPayDest = getPaymentDestinationInfo(
			verifyingOrder.paymentMethod,
			data.settings,
			verifyingOrder.branchName,
			verifyingOrder.branchAddress
		)}
		{@const vPayStatus = getPaymentStatusMeta(verifyingOrder.paymentStatus)}
		{@const customerWaChat = buildCustomerWhatsAppUrl(
			verifyingOrder.customerPhone,
			`Halo Kak ${verifyingOrder.customerName}, kami dari Admin ${data.companyName}${verifyingOrder.branchName ? ` (${verifyingOrder.branchName})` : ''} terkait verifikasi pembayaran pesanan ${verifyingOrder.orderCode} sebesar ${formatRupiah(verifyingOrder.totalAmount)}.`
		)}

		<div class="space-y-5">
			<!-- Nominal & Status -->
			<div
				class="flex flex-wrap items-center justify-between gap-3 rounded-[1.5rem] border-2 border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-400/30 dark:bg-emerald-500/10"
			>
				<div>
					<p class="text-[11px] font-bold tracking-wider text-emerald-700 uppercase dark:text-emerald-300">
						Total Tagihan yang Harus Masuk
					</p>
					<p class="mt-0.5 text-2xl font-extrabold text-neutral-950 dark:text-white">
						{formatRupiah(verifyingOrder.totalAmount)}
					</p>
					<p class="mt-0.5 font-mono text-xs text-neutral-600 dark:text-neutral-300">
						Ref: {verifyingOrder.paymentReference ?? `PAY-${verifyingOrder.orderCode}`} ·
						{getPaymentProviderLabel(verifyingOrder.paymentProvider)}
					</p>
				</div>
				<span class="rounded-full border px-3 py-1 text-xs font-bold {vPayStatus.badgeClass}">
					{vPayStatus.label}
				</span>
			</div>

			<!-- Data Pemesan & Tujuan Bayar -->
			<div
				class="grid gap-3 rounded-[1.5rem] border border-neutral-200/80 bg-surface p-4 text-xs sm:grid-cols-2 dark:border-white/10 dark:bg-black"
			>
				<div class="space-y-1">
					<p class="text-neutral-500 dark:text-neutral-400">Data Pemesan</p>
					<p class="font-bold text-neutral-950 dark:text-white">{verifyingOrder.customerName}</p>
					<p class="text-neutral-600 dark:text-neutral-300">{verifyingOrder.customerPhone}</p>
					<p class="text-neutral-500 dark:text-neutral-400">{verifyingOrder.customerEmail}</p>
					{#if customerWaChat}
						<a
							href={customerWaChat}
							target="_blank"
							rel="noopener noreferrer"
							class="mt-1.5 inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-800 transition hover:bg-emerald-600 hover:text-white dark:border-emerald-400/35 dark:bg-emerald-400/15 dark:text-emerald-300 dark:hover:bg-emerald-400 dark:hover:text-black"
						>
							Buka Chat WA Pemesan →
						</a>
					{/if}
				</div>

				<div class="space-y-1">
					<p class="text-neutral-500 dark:text-neutral-400">Tujuan &amp; Metode Pembayaran</p>
					<p class="font-bold text-neutral-950 dark:text-white">{vPayMethod.label}</p>
					<p class="font-mono font-semibold text-neutral-800 dark:text-neutral-200">
						{vPayDest.detailLine}
					</p>
					<p class="text-neutral-500 dark:text-neutral-400">
						Jadwal: {formatDateId(verifyingOrder.startDate)} – {formatDateId(verifyingOrder.endDate)}
						({verifyingOrder.durationDays} hari)
					</p>
				</div>

				{#if verifyingOrder.paymentProofNote}
					<div
						class="rounded-2xl border border-sky-200 bg-sky-50 p-3 text-sky-900 sm:col-span-2 dark:border-sky-400/30 dark:bg-sky-400/15 dark:text-sky-100"
					>
						<strong class="text-sky-950 dark:text-white">Catatan Bukti WA dari Pemesan:</strong>
						{verifyingOrder.paymentProofNote}
					</div>
				{/if}
			</div>

			<!-- Ringkasan Barang -->
			<div class="rounded-[1.5rem] border border-neutral-200/80 bg-white p-4 text-xs dark:border-white/10 dark:bg-[#121216]">
				<p class="font-bold text-neutral-950 dark:text-white">
					Barang Disewa ({verifyingOrder.items.length} jenis)
				</p>
				<ul class="mt-2 divide-y divide-neutral-200/70 dark:divide-white/10">
					{#each verifyingOrder.items as line (line.id)}
						<li class="flex items-center justify-between gap-2 py-1.5">
							<span class="text-neutral-700 dark:text-neutral-300">
								{line.itemName}{#if line.variant} ({line.variant}){/if} × {line.quantity} unit
							</span>
							<span class="font-semibold text-neutral-950 dark:text-white">
								{formatRupiah(line.lineTotal)}
							</span>
						</li>
					{/each}
				</ul>
			</div>

			<!-- Catatan Verifikasi Admin -->
			<div>
				<label
					for="adm-verify-note"
					class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300"
				>
					Catatan Hasil Cek Bukti WhatsApp (Opsional)
				</label>
				<textarea
					id="adm-verify-note"
					rows="2"
					bind:value={verifyNote}
					placeholder="Contoh: Mutasi BCA Rp 425.000 a.n. Budi masuk & bukti transfer di WA sesuai."
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
				></textarea>
			</div>

			<!-- Tombol Aksi Verifikasi -->
			<div
				class="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-200/80 pt-4 dark:border-white/10"
			>
				<button
					type="button"
					disabled={verifyingAction !== null}
					onclick={() => handleVerifyDecision('reject')}
					class="rounded-full border border-red-300 bg-red-50 px-4 py-2.5 text-xs font-bold text-red-700 transition hover:bg-red-600 hover:text-white disabled:opacity-60 dark:border-red-400/35 dark:bg-red-500/15 dark:text-red-300 dark:hover:bg-red-500 dark:hover:text-white"
				>
					{verifyingAction === 'reject' ? 'Menyimpan...' : '✗ Tolak / Minta Bukti Ulang'}
				</button>

				<div class="flex items-center gap-2">
					<button
						type="button"
						disabled={verifyingAction !== null}
						onclick={() => (verifyingOrder = null)}
						class="rounded-full border border-neutral-300 bg-white px-4 py-2.5 text-xs font-bold text-neutral-700 transition hover:border-neutral-950 dark:border-white/20 dark:bg-black dark:text-neutral-300"
					>
						Batal
					</button>
					<button
						type="button"
						disabled={verifyingAction !== null}
						onclick={() => handleVerifyDecision('approve')}
						class="rounded-full bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60 dark:bg-emerald-400 dark:text-black dark:hover:bg-emerald-300"
					>
						{verifyingAction === 'approve'
							? 'Memverifikasi...'
							: '✓ Verifikasi Lunas & Konfirmasi Pesanan'}
					</button>
				</div>
			</div>
		</div>
	{/if}
</Modal>

<Modal
	open={Boolean(selectedOrder)}
	title={selectedOrder ? `Kelola Pesanan ${selectedOrder.orderCode}` : 'Kelola Pesanan'}
	subtitle="Verifikasi pembayaran, update status sewa, dan catat pengembalian unit."
	onClose={() => (selectedOrder = null)}
>
	{#if selectedOrder}
		{@const payMethod = getPaymentMethodInfo(selectedOrder.paymentMethod)}
		{@const manageWaChat = buildCustomerWhatsAppUrl(
			selectedOrder.customerPhone,
			`Halo Kak ${selectedOrder.customerName}, kami dari Admin ${data.companyName} terkait pesanan sewa ${selectedOrder.orderCode}.`
		)}
		<form onsubmit={handleSaveOrder} class="space-y-5">
			<!-- Ringkasan Pemesan -->
			<div
				class="grid gap-3 rounded-[1.5rem] border border-neutral-200/80 bg-surface p-4 text-xs sm:grid-cols-2 dark:border-white/10 dark:bg-black"
			>
				<div>
					<p class="text-neutral-500 dark:text-neutral-400">Pemesan</p>
					<p class="font-bold text-neutral-950 dark:text-white">{selectedOrder.customerName}</p>
					<p class="text-neutral-600 dark:text-neutral-300">{selectedOrder.customerPhone}</p>
					{#if selectedOrder.emergencyPhone}
						<p class="text-neutral-500 dark:text-neutral-400">
							Darurat: {selectedOrder.emergencyPhone}
						</p>
					{/if}
					{#if manageWaChat}
						<a
							href={manageWaChat}
							target="_blank"
							rel="noopener noreferrer"
							class="mt-1.5 inline-flex rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-800 transition hover:bg-emerald-600 hover:text-white dark:border-emerald-400/35 dark:bg-emerald-400/15 dark:text-emerald-300"
						>
							Chat WA Pemesan →
						</a>
					{/if}
				</div>
				<div>
					<p class="text-neutral-500 dark:text-neutral-400">Pengiriman &amp; Pembayaran</p>
					{#if selectedOrder.branchName}
						<p class="font-bold text-emerald-700 dark:text-emerald-400">
							📍 {selectedOrder.branchName}
						</p>
					{/if}
					<p class="font-bold text-neutral-950 dark:text-white">
						{selectedOrder.deliveryMethod === 'delivery'
							? `Delivery (${selectedOrder.deliveryRegion ?? '-'})`
							: 'Ambil di Kios'}
					</p>
					{#if selectedOrder.deliveryAddress}
						<p class="text-neutral-600 dark:text-neutral-300">{selectedOrder.deliveryAddress}</p>
					{/if}
					<p class="mt-1 font-bold text-neutral-700 dark:text-neutral-200">
						{payMethod.label} · Total {formatRupiah(selectedOrder.totalAmount)}
					</p>
				</div>
				{#if selectedOrder.paymentProofNote}
					<div
						class="rounded-2xl border border-sky-200 bg-sky-50 p-3 text-sky-800 sm:col-span-2 dark:border-sky-400/30 dark:bg-sky-400/15 dark:text-sky-200"
					>
						<strong class="text-sky-950 dark:text-white">Catatan Bukti Bayar Pemesan:</strong>
						{selectedOrder.paymentProofNote}
					</div>
				{/if}
				{#if selectedOrder.returnRequestedAt}
					<div
						class="rounded-2xl border border-violet-200 bg-violet-50 p-3 text-violet-800 sm:col-span-2 dark:border-violet-400/30 dark:bg-violet-500/15 dark:text-violet-200"
					>
						<strong class="text-violet-950 dark:text-white">Pengajuan Pengembalian:</strong>
						{selectedOrder.returnMethod === 'pickup_courier' ? 'Dijemput Kurir' : 'Antar ke Kios'}
						({formatDateTimeId(selectedOrder.returnRequestedAt)})
						{#if selectedOrder.returnNotes}
							— "{selectedOrder.returnNotes}"
						{/if}
					</div>
				{/if}
			</div>

			<!-- Status Pembayaran & Status Sewa -->
			<div class="grid gap-4 sm:grid-cols-2">
				<div>
					<label
						for="adm-pay-status"
						class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300"
					>
						Status Pembayaran
					</label>
					<select
						id="adm-pay-status"
						bind:value={editPaymentStatus}
						onchange={(e) => {
							if (e.currentTarget.value === 'paid' && editOrderStatus === 'pending_payment') {
								editOrderStatus = 'confirmed';
							}
						}}
						class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:[color-scheme:dark] dark:focus:border-white"
					>
						<option value="unpaid" class="bg-white text-neutral-950 dark:bg-neutral-950 dark:text-white">
							Belum Dibayar
						</option>
						<option
							value="waiting_verification"
							class="bg-white text-neutral-950 dark:bg-neutral-950 dark:text-white"
						>
							Menunggu Verifikasi WA
						</option>
						<option value="paid" class="bg-white text-neutral-950 dark:bg-neutral-950 dark:text-white">
							Lunas (Terverifikasi)
						</option>
						<option value="failed" class="bg-white text-neutral-950 dark:bg-neutral-950 dark:text-white">
							Gagal / Perlu Bukti Ulang
						</option>
						<option value="refunded" class="bg-white text-neutral-950 dark:bg-neutral-950 dark:text-white">
							Refund
						</option>
					</select>
				</div>

				<div>
					<label
						for="adm-order-status"
						class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300"
					>
						Status Penyewaan
					</label>
					<select
						id="adm-order-status"
						bind:value={editOrderStatus}
						class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:[color-scheme:dark] dark:focus:border-white"
					>
						<option
							value="pending_payment"
							class="bg-white text-neutral-950 dark:bg-neutral-950 dark:text-white"
						>
							Menunggu Pembayaran
						</option>
						<option
							value="confirmed"
							class="bg-white text-neutral-950 dark:bg-neutral-950 dark:text-white"
						>
							Terkonfirmasi / Siap Serah Terima
						</option>
						<option
							value="active_rental"
							class="bg-white text-neutral-950 dark:bg-neutral-950 dark:text-white"
						>
							Sedang Disewa (Barang di Pemesan)
						</option>
						<option
							value="return_requested"
							class="bg-white text-neutral-950 dark:bg-neutral-950 dark:text-white"
						>
							Pemesan Ajukan Pengembalian
						</option>
						<option
							value="returned"
							class="bg-white text-neutral-950 dark:bg-neutral-950 dark:text-white"
						>
							Barang Kembali &amp; Selesai
						</option>
						<option
							value="cancelled"
							class="bg-white text-neutral-950 dark:bg-neutral-950 dark:text-white"
						>
							Dibatalkan
						</option>
					</select>
				</div>
			</div>

			<div>
				<label
					for="adm-pay-note"
					class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300"
				>
					Catatan Bukti Bayar / Verifikasi WhatsApp
				</label>
				<input
					id="adm-pay-note"
					type="text"
					bind:value={editPaymentProofNote}
					placeholder="Mis. Bukti transfer BCA a.n. Pemesan sudah dicek di WA"
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
				/>
			</div>

			<!-- Verifikasi Pengembalian Per Barang -->
			<div
				class="space-y-3 rounded-[1.5rem] border border-neutral-200 bg-surface p-4 dark:border-white/15 dark:bg-black/50"
			>
				<div class="flex flex-wrap items-center justify-between gap-2">
					<h3 class="text-xs font-bold tracking-wider text-neutral-950 uppercase dark:text-white">
						Checklist Pengembalian Unit
					</h3>
					<button
						type="button"
						onclick={markAllItemsReturnedGood}
						class="rounded-full bg-emerald-600 px-3.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 dark:bg-emerald-400 dark:text-black dark:hover:bg-emerald-300"
					>
						✓ Tandai Semua Sudah Kembali Baik
					</button>
				</div>

				<div class="space-y-2.5">
					{#each editItemReturns as row (row.orderItemId)}
						<div
							class="grid items-center gap-2 rounded-2xl border border-neutral-200/80 bg-white p-3 text-xs sm:grid-cols-12 dark:border-white/10 dark:bg-[#121216]"
						>
							<div class="sm:col-span-6">
								<p class="font-bold text-neutral-950 dark:text-white">{row.itemName}</p>
								<p class="text-xs text-neutral-500 dark:text-neutral-400">
									Disewa: {row.quantity} unit
									{#if row.variant}
										· {row.variant}
									{/if}
								</p>
							</div>
							<div class="sm:col-span-3">
								<label class="block text-sm text-neutral-500 dark:text-neutral-400">
									Kembali
									<input
										type="number"
										min="0"
										max={row.quantity}
										bind:value={row.returnedQty}
										class="mt-0.5 w-full rounded-xl border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-bold text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
									/>
								</label>
							</div>
							<div class="sm:col-span-3">
								<label class="block text-sm text-neutral-500 dark:text-neutral-400">
									Kondisi
									<select
										bind:value={row.returnCondition}
										class="mt-0.5 w-full rounded-xl border border-neutral-300 bg-white px-2 py-1.5 text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:[color-scheme:dark] dark:focus:border-white"
									>
										<option value="pending" class="bg-white text-neutral-950 dark:bg-neutral-950 dark:text-white">
											Belum
										</option>
										<option value="good" class="bg-white text-neutral-950 dark:bg-neutral-950 dark:text-white">
											Baik
										</option>
										<option value="damaged" class="bg-white text-neutral-950 dark:bg-neutral-950 dark:text-white">
											Rusak/Kurang
										</option>
									</select>
								</label>
							</div>
						</div>
					{/each}
				</div>
			</div>

			<!-- Kondisi Umum, Denda & Catatan Pengembalian -->
			<div class="grid gap-4 sm:grid-cols-2">
				<div>
					<label
						for="adm-ret-cond"
						class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300"
					>
						Hasil Cek Kondisi Pengembalian
					</label>
					<select
						id="adm-ret-cond"
						bind:value={editReturnCondition}
						class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:[color-scheme:dark] dark:focus:border-white"
					>
						<option value="" class="bg-white text-neutral-950 dark:bg-neutral-950 dark:text-white">
							-- Belum Dicek --
						</option>
						<option value="good" class="bg-white text-neutral-950 dark:bg-neutral-950 dark:text-white">
							Baik &amp; Lengkap
						</option>
						<option
							value="minor_issue"
							class="bg-white text-neutral-950 dark:bg-neutral-950 dark:text-white"
						>
							Catatan Ringan
						</option>
						<option value="damaged" class="bg-white text-neutral-950 dark:bg-neutral-950 dark:text-white">
							Ada Kerusakan
						</option>
						<option
							value="missing_part"
							class="bg-white text-neutral-950 dark:bg-neutral-950 dark:text-white"
						>
							Kelengkapan Kurang
						</option>
					</select>
				</div>

				<div>
					<label
						for="adm-late-fee"
						class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300"
					>
						Denda Keterlambatan / Kerusakan (Rp)
					</label>
					<input
						id="adm-late-fee"
						type="number"
						min="0"
						step="5000"
						bind:value={editLateFee}
						class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
					/>
				</div>
			</div>

			<!-- Penyesuaian Ongkir Delivery & Uang Jaminan / Deposit -->
			<div class="grid gap-4 sm:grid-cols-2">
				<div>
					<label
						for="adm-delivery-fee"
						class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300"
					>
						Biaya Ongkir Delivery (Rp)
					</label>
					<input
						id="adm-delivery-fee"
						type="number"
						min="0"
						step="5000"
						bind:value={editDeliveryFee}
						class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
					/>
				</div>
				<div>
					<label
						for="adm-deposit-amt"
						class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300"
					>
						Uang Jaminan / Deposit (Rp)
					</label>
					<input
						id="adm-deposit-amt"
						type="number"
						min="0"
						step="10000"
						bind:value={editDepositAmount}
						class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
					/>
				</div>
			</div>

			<div>
				<label
					for="adm-ret-notes"
					class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300"
				>
					Catatan Serah Terima / Pengembalian
				</label>
				<textarea
					id="adm-ret-notes"
					rows="2"
					bind:value={editReturnNotes}
					placeholder="Catatan pemeriksaan barang saat dikembalikan..."
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
				></textarea>
			</div>

			<!-- Pengaturan Poin Sewa ke Rekening Penyewa -->
			<div
				class="rounded-[1.5rem] border border-amber-200 bg-amber-50 p-4 dark:border-amber-400/30 dark:bg-amber-400/15"
			>
				{#if selectedOrder.pointsAwardedAt}
					<p class="text-xs font-bold text-amber-800 dark:text-amber-300">
						★ +{selectedOrder.pointsEarned} Poin Sudah Masuk ke Rekening Poin Penyewa
					</p>
					<p class="mt-0.5 text-xs text-amber-700 dark:text-amber-200/80">
						Dikreditkan pada {formatDateTimeId(selectedOrder.pointsAwardedAt)}.
					</p>
				{:else}
					<div class="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
						<div>
							<label
								for="adm-pts-award"
								class="block text-sm font-bold text-amber-800 dark:text-amber-300"
							>
								★ Poin Sewa Masuk ke Rekening Penyewa
							</label>
							<p class="mt-0.5 text-xs text-amber-700 dark:text-amber-200/80">
								Otomatis cair saat status disimpan sebagai
								<strong class="text-amber-950 dark:text-white">Barang Kembali &amp; Selesai</strong>.
							</p>
						</div>
						<input
							id="adm-pts-award"
							type="number"
							min="0"
							max="100000"
							bind:value={editPointsToAward}
							class="w-28 rounded-full border border-amber-300 bg-white px-4 py-2 text-center text-sm font-semibold text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-amber-400/40 dark:bg-black dark:text-white dark:focus:border-white"
						/>
					</div>
				{/if}
			</div>

			<div
				class="flex items-center justify-end gap-3 border-t border-neutral-200/80 pt-4 dark:border-white/10"
			>
				<button
					type="button"
					onclick={() => (selectedOrder = null)}
					class="rounded-full border border-neutral-300 bg-white px-5 py-2 text-xs font-bold text-neutral-700 transition hover:border-neutral-950 hover:text-neutral-950 dark:border-white/20 dark:bg-black dark:text-neutral-300 dark:hover:border-white dark:hover:text-white"
				>
					Batal
				</button>
				<button
					type="submit"
					disabled={saving}
					class="rounded-full bg-neutral-950 px-6 py-2.5 text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
				>
					{saving ? 'Menyimpan...' : 'Simpan Status Transaksi'}
				</button>
			</div>
		</form>
	{/if}
</Modal>

<Toast message={toastMessage} variant={toastVariant} onDismiss={() => (toastMessage = null)} />
