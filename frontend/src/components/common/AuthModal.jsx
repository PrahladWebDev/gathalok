import React, { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { login, register, resendVerification, clearError, clearPendingVerification } from '../../store/slices/authSlice';
import { closeAuthModal, openAuthModal } from '../../store/slices/uiSlice';
import toast from 'react-hot-toast';
import { useI18n } from '../../i18n';
import './AuthModal.css';

const AuthModal = () => {
  const { t } = useI18n();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { authModal } = useSelector(s => s.ui);
  const { loading, error, pendingVerificationEmail } = useSelector(s => s.auth);

  const [form, setForm] = useState({ name: '', username: '', email: '', password: '' });

  useEffect(() => {
    dispatch(clearError());
    dispatch(clearPendingVerification());
    setForm({ name: '', username: '', email: '', password: '' });
  }, [authModal, dispatch]);

  if (!authModal) return null;
  const isLogin = authModal === 'login';

  const handle = (e) => setForm(p => ({ ...p, [e.target.name]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    const action = isLogin
      ? login({ email: form.email, password: form.password })
      : register(form);
    const res = await dispatch(action);

    if (res.meta.requestStatus === 'fulfilled') {
      if (isLogin) {
        toast.success(t('Welcome back, seeker of tales!'));
        dispatch(closeAuthModal());
      }
      // register: stays open, shows the "check your email" panel below
    }
  };

  const handleResend = async () => {
    const email = pendingVerificationEmail || form.email;
    if (!email) return;
    const res = await dispatch(resendVerification(email));
    if (res.meta.requestStatus === 'fulfilled') {
      toast.success(res.payload.message || t('Verification email sent!'));
    }
  };

  const goToForgotPassword = () => {
    dispatch(closeAuthModal());
    navigate('/forgot-password');
  };

  // ─── "Check your email" panel (shown after successful registration) ───
  if (!isLogin && pendingVerificationEmail) {
    return (
      <div className="auth-overlay" onClick={() => dispatch(closeAuthModal())}>
        <div className="auth-modal" onClick={e => e.stopPropagation()}>
          <div className="auth-modal__accent" />
          <button className="auth-modal__close" onClick={() => dispatch(closeAuthModal())}>✕</button>

          <div className="auth-modal__logo">
            <span className="auth-modal__om">॥</span>
            <span className="auth-modal__brand">GathaLok</span>
          </div>

          <div className="auth-modal__check-icon">✉️</div>
          <h2 className="auth-modal__title" style={{ textAlign: 'center' }}>{t('Check Your Email')}</h2>
          <p className="auth-modal__subtitle" style={{ textAlign: 'center' }}>
            {t("We've sent a verification link to")} <strong>{pendingVerificationEmail}</strong>.{' '}
            {t('Click it to activate your account, then sign in.')}
          </p>

          {error?.message && <p className="auth-modal__error">⚠ {error.message}</p>}

          <button className="btn btn-gold btn-full btn-lg" onClick={handleResend} disabled={loading}>
            {loading ? t('Sending…') : t('Resend Verification Email')}
          </button>

          <p className="auth-modal__switch">
            {t('Already verified?')}{' '}
            <button className="auth-modal__switch-btn" onClick={() => dispatch(openAuthModal('login'))}>
              {t('Sign in')}
            </button>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-overlay" onClick={() => dispatch(closeAuthModal())}>
      <div className="auth-modal" onClick={e => e.stopPropagation()}>
        {/* Decorative top border */}
        <div className="auth-modal__accent" />

        <button className="auth-modal__close" onClick={() => dispatch(closeAuthModal())}>✕</button>

        <div className="auth-modal__logo">
          <span className="auth-modal__om">॥</span>
          <span className="auth-modal__brand">GathaLok</span>
        </div>

        <h2 className="auth-modal__title">
          {isLogin ? t('Welcome Back') : t('Begin Your Journey')}
        </h2>
        <p className="auth-modal__subtitle">
          {isLogin
            ? t('Sign in to continue exploring Indian folklore')
            : t("Join thousands discovering India's mythological heritage")}
        </p>

        <form onSubmit={submit} className="auth-modal__form">
          {!isLogin && (
            <div className="form-group">
              <label className="form-label">{t('Full Name')}</label>
              <input
                className="form-input"
                name="name"
                value={form.name}
                onChange={handle}
                placeholder="Arjun Sharma"
                required
              />
            </div>
          )}
          {!isLogin && (
            <div className="form-group">
              <label className="form-label">{t('Username')}</label>
              <input
                className="form-input"
                name="username"
                value={form.username}
                onChange={handle}
                placeholder="arjunsharma"
                pattern="[a-z0-9_]{3,20}"
                title={t('3-20 chars: lowercase letters, numbers, underscores')}
                required
              />
            </div>
          )}
          <div className="form-group">
            <label className="form-label">{t('Email')}</label>
            <input
              className="form-input"
              name="email"
              type="email"
              value={form.email}
              onChange={handle}
              placeholder="you@example.com"
              required
            />
          </div>
          <div className="form-group">
            <div className="auth-modal__label-row">
              <label className="form-label">{t('Password')}</label>
              {isLogin && (
                <button type="button" className="auth-modal__forgot-btn" onClick={goToForgotPassword}>
                  {t('Forgot password?')}
                </button>
              )}
            </div>
            <input
              className="form-input"
              name="password"
              type="password"
              value={form.password}
              onChange={handle}
              placeholder={isLogin ? '••••••••' : t('Min 6 characters')}
              minLength={6}
              required
            />
          </div>

          {error?.message && (
            <div className="auth-modal__error">
              <p>⚠ {error.message}</p>
              {error.notVerified && (
                <button type="button" className="auth-modal__resend-link" onClick={handleResend} disabled={loading}>
                  {loading ? t('Sending…') : t('Resend verification email')}
                </button>
              )}
            </div>
          )}

          <button type="submit" className="btn btn-gold btn-full btn-lg" disabled={loading}>
            {loading ? t('Please wait…') : isLogin ? t('Sign In') : t('Create Account')}
          </button>
        </form>

        <p className="auth-modal__switch">
          {isLogin ? t("Don't have an account?") + ' ' : t('Already a member?') + ' '}
          <button
            className="auth-modal__switch-btn"
            onClick={() => dispatch(openAuthModal(isLogin ? 'register' : 'login'))}
          >
            {isLogin ? t('Join free') : t('Sign in')}
          </button>
        </p>

        {!isLogin && (
          <p className="auth-modal__terms">
            {t('By joining, you agree to our Terms of Service and Privacy Policy.')}
          </p>
        )}
      </div>
    </div>
  );
};

export default AuthModal;
