import { z } from 'zod';

const normalizedEmailSchema = z
	.string()
	.trim()
	.toLowerCase()
	.email('Masukkan alamat email yang valid.')
	.max(180, 'Alamat email terlalu panjang.');

export const sendRegisterOtpSchema = z.object({
	name: z
		.string()
		.trim()
		.min(2, 'Nama lengkap minimal 2 karakter.')
		.max(120, 'Nama lengkap maksimal 120 karakter.'),
	email: normalizedEmailSchema,
	password: z
		.string()
		.min(8, 'Kata sandi minimal 8 karakter.')
		.max(128, 'Kata sandi maksimal 128 karakter.')
});

export const verifyRegisterOtpSchema = sendRegisterOtpSchema.extend({
	otp: z
		.string()
		.trim()
		.regex(/^\d{6}$/, 'Kode OTP harus berupa 6 digit angka.')
});

export const sendPasswordResetOtpSchema = z.object({
	email: normalizedEmailSchema
});

export const verifyPasswordResetOtpSchema = z.object({
	email: normalizedEmailSchema,
	otp: z
		.string()
		.trim()
		.regex(/^\d{6}$/, 'Kode OTP harus berupa 6 digit angka.'),
	newPassword: z
		.string()
		.min(8, 'Kata sandi baru minimal 8 karakter.')
		.max(128, 'Kata sandi baru maksimal 128 karakter.')
});

export type SendRegisterOtpInput = z.infer<typeof sendRegisterOtpSchema>;
export type VerifyRegisterOtpInput = z.infer<typeof verifyRegisterOtpSchema>;
export type SendPasswordResetOtpInput = z.infer<typeof sendPasswordResetOtpSchema>;
export type VerifyPasswordResetOtpInput = z.infer<typeof verifyPasswordResetOtpSchema>;
