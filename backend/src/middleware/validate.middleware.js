'use strict';

const { z } = require('zod');
const { ApiError } = require('../utils/apiError');

const emailSchema = z
  .string({ required_error: 'Email is required.' })
  .trim()
  .toLowerCase()
  .email('Please enter a valid email address.')
  .max(255, 'Email address is too long.');

const passwordSchema = z
  .string({ required_error: 'Password is required.' })
  .min(8, 'Password must be at least 8 characters long.')
  .max(128, 'Password must be 128 characters or fewer.')
  .regex(/[A-Za-z]/, 'Password must include at least one letter.')
  .regex(/[0-9]/, 'Password must include at least one number.');

const otpSchema = z
  .string({ required_error: 'Verification code is required.' })
  .trim()
  .regex(/^\d{6}$/, 'Verification code must be exactly 6 digits.');

const purposeSchema = z.enum(['email_verification', 'password_reset'], {
  errorMap: () => ({ message: 'Invalid verification purpose.' }),
});

const schemas = {
  register: z.object({
    email: emailSchema,
    password: passwordSchema,
  }),
  sendOtp: z.object({
    email: emailSchema,
    purpose: purposeSchema.default('email_verification'),
  }),
  verifyOtp: z.object({
    email: emailSchema,
    otp: otpSchema,
    purpose: purposeSchema.default('email_verification'),
  }),
  login: z.object({
    email: emailSchema,
    password: z.string({ required_error: 'Password is required.' }).min(1, 'Password is required.').max(128),
  }),
  forgotPassword: z.object({
    email: emailSchema,
  }),
  resetPassword: z
    .object({
      email: emailSchema,
      resetToken: z.string().trim().min(10).max(1024).optional(),
      otp: otpSchema.optional(),
      newPassword: passwordSchema,
    })
    .refine((data) => Boolean(data.resetToken || data.otp), {
      message: 'Either a verified reset token or 6-digit verification code is required.',
      path: ['otp'],
    }),
};

function validateBody(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body || {});
    if (!result.success) {
      const firstIssue = result.error.issues[0];
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join('.') || 'body',
        message: issue.message,
      }));
      return next(
        new ApiError(400, firstIssue ? firstIssue.message : 'Validation failed.', 'VALIDATION_ERROR', details)
      );
    }
    req.body = result.data;
    return next();
  };
}

module.exports = {
  schemas,
  validateBody,
};
