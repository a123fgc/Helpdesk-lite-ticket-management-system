import { useEffect, useRef, useState } from 'react';
import Layout from '../components/layout/Layout';
import PageHeader from '../components/common/PageHeader';
import SectionCard from '../components/common/SectionCard';
import Button from '../components/common/Button';
import Input, { Select, Textarea } from '../components/common/Input';
import Alert from '../components/common/Alert';
import AutoDismissAlert from '../components/common/AutoDismissAlert';
import Avatar from '../components/common/Avatar';
import ConfirmDialog from '../components/common/ConfirmDialog';
import { Skeleton } from '../components/common/Skeleton';
import { useAuth } from '../context/AuthContext';
import { profileApi } from '../api/endpoints';
import { getApiErrorMessage } from '../api/axios';

const SECTIONS = [
  { id: 'profile', label: 'Profile', description: 'Photo and personal details' },
  { id: 'security', label: 'Security', description: 'Password and active sessions' },
  { id: 'preferences', label: 'Preferences', description: 'Notifications and locale' },
  { id: 'billing', label: 'Billing', description: 'Plan and invoices' },
];

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

const TIMEZONES = (() => {
  const common = [
    'UTC', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles',
    'America/Sao_Paulo', 'Europe/London', 'Europe/Berlin', 'Europe/Paris',
    'Africa/Johannesburg', 'Asia/Dubai', 'Asia/Kolkata', 'Asia/Singapore', 'Asia/Tokyo',
    'Australia/Sydney', 'Pacific/Auckland',
  ];
  try {
    if (typeof Intl.supportedValuesOf === 'function') {
      return Array.from(new Set([...common, ...Intl.supportedValuesOf('timeZone')])).sort();
    }
  } catch {
    // Older browsers: the curated list above is still useful.
  }
  return common;
})();

const TIMEOUTS = [
  { value: 0, label: 'Default (follows workspace policy)' },
  { value: 15, label: '15 minutes' },
  { value: 30, label: '30 minutes' },
  { value: 60, label: '1 hour' },
  { value: 240, label: '4 hours' },
  { value: 480, label: '8 hours' },
  { value: 1440, label: '24 hours' },
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_RE = /^[A-Za-z0-9_.-]{3,30}$/;
const PHONE_RE = /^[0-9+()\-\s.]{5,40}$/;

function profileFormFrom(user) {
  return {
    full_name: user?.full_name || '',
    email: user?.email || '',
    username: user?.username || '',
    phone: user?.phone || '',
    job_title: user?.job_title || '',
    bio: user?.bio || '',
  };
}

function preferencesFormFrom(user) {
  const prefs = user?.preferences || {};
  return {
    email_notifications: prefs.email_notifications ?? true,
    notify_ticket_assigned: prefs.notify_ticket_assigned ?? true,
    notify_ticket_message: prefs.notify_ticket_message ?? true,
    notify_sla_breach: prefs.notify_sla_breach ?? true,
    weekly_digest: prefs.weekly_digest ?? false,
    session_timeout_minutes: prefs.session_timeout_minutes ?? 0,
    timezone: user?.timezone || 'UTC',
    locale: user?.locale || 'en',
  };
}

function validateProfile(form) {
  if (!form.full_name.trim()) return 'Full name is required';
  if (!EMAIL_RE.test(form.email.trim())) return 'Enter a valid email address';
  if (form.username.trim() && !USERNAME_RE.test(form.username.trim())) {
    return 'Username must be 3–30 characters: letters, numbers, dots, dashes or underscores';
  }
  if (form.phone.trim() && !PHONE_RE.test(form.phone.trim())) {
    return 'Enter a valid phone number (digits, +, -, spaces and parentheses only)';
  }
  return null;
}

function Toggle({ id, label, description, checked, onChange, disabled }) {
  return (
    <label
      htmlFor={id}
      className="flex cursor-pointer items-start justify-between gap-4 rounded-control border border-line-soft bg-muted/40 p-4 transition hover:border-line hover:bg-muted"
    >
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-ink">{label}</span>
        <span className="mt-0.5 block text-xs leading-5 text-ink-muted">{description}</span>
      </span>
      <span className="relative mt-0.5 inline-flex shrink-0">
        <input
          id={id}
          type="checkbox"
          className="peer sr-only"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          disabled={disabled}
        />
        <span className="h-6 w-11 rounded-full bg-line transition-colors peer-checked:bg-primary peer-disabled:opacity-50" aria-hidden="true" />
        <span className="absolute left-1 top-1 h-4 w-4 rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-5 peer-disabled:opacity-50" aria-hidden="true" />
      </span>
    </label>
  );
}

function PasswordField({ label, name, value, onChange, error, autoComplete, visible, onToggle, hint }) {
  return (
    <Input
      label={label}
      name={name}
      type={visible ? 'text' : 'password'}
      value={value}
      onChange={onChange}
      autoComplete={autoComplete}
      error={error}
      hint={hint}
      trailing={
        <button
          type="button"
          onClick={onToggle}
          aria-label={visible ? `Hide ${label}` : `Show ${label}`}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-muted transition hover:bg-muted hover:text-ink"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-4 w-4" aria-hidden="true">
            {visible ? (
              <>
                <path strokeLinecap="round" d="M3 3l18 18" />
                <path d="M10.6 5.2A9.8 9.8 0 0 1 12 5c5 0 9 4.5 9 7a10.6 10.6 0 0 1-2.3 3.4M6.3 6.4A10.6 10.6 0 0 0 3 12c0 2.5 4 7 9 7 1.4 0 2.7-.4 3.8-1" />
              </>
            ) : (
              <>
                <path d="M3 12s3.6-7 9-7 9 7 9 7-3.6 7-9 7-9-7-9-7Z" />
                <circle cx="12" cy="12" r="3" />
              </>
            )}
          </svg>
        </button>
      }
    />
  );
}

export default function Settings() {
  const { user, updateUser, applyToken, refreshAvatar } = useAuth();
  const [ready, setReady] = useState(false);
  const [section, setSection] = useState('profile');
  const [profile, setProfile] = useState(() => profileFormFrom(user));
  const [savedProfile, setSavedProfile] = useState(() => profileFormFrom(user));
  const [preferences, setPreferences] = useState(() => preferencesFormFrom(user));
  const [passwords, setPasswords] = useState({ current_password: '', new_password: '', confirm_password: '' });
  const [visible, setVisible] = useState({ current: false, next: false, confirm: false });
  const [busy, setBusy] = useState({});
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    let active = true;
    profileApi.get()
      .then((response) => {
        if (!active) return;
        const nextProfile = profileFormFrom(response.data);
        setProfile(nextProfile);
        setSavedProfile(nextProfile);
        setPreferences(preferencesFormFrom(response.data));
        updateUser(response.data);
      })
      .catch((error) => {
        if (active) setErrors((current) => ({ ...current, load: getApiErrorMessage(error) }));
      })
      .finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, [updateUser]);

  function setProfileField(name, value) {
    setProfile((current) => ({ ...current, [name]: value }));
  }

  function cancelProfile() {
    setProfile(savedProfile);
    setErrors((current) => ({ ...current, profile: '' }));
  }

  function setPreferenceField(name, value) {
    setPreferences((current) => ({ ...current, [name]: value }));
  }

  function start(key) {
    setBusy((current) => ({ ...current, [key]: true }));
    setErrors((current) => ({ ...current, [key]: '' }));
    setNotice(null);
  }

  function finish(key) {
    setBusy((current) => ({ ...current, [key]: false }));
  }

  async function saveProfile(event) {
    event.preventDefault();
    const invalid = validateProfile(profile);
    if (invalid) {
      setErrors((current) => ({ ...current, profile: invalid }));
      return;
    }
    start('profile');
    try {
      const response = await profileApi.update(profile);
      applyToken(response.data.token);
      updateUser(response.data.user);
      const nextProfile = profileFormFrom(response.data.user);
      setProfile(nextProfile);
      setSavedProfile(nextProfile);
      await refreshAvatar();
      setNotice({ section: 'profile', message: 'Your profile has been updated.' });
    } catch (error) {
      setErrors((current) => ({ ...current, profile: getApiErrorMessage(error) }));
    } finally {
      finish('profile');
    }
  }

  async function savePreferences(event) {
    event.preventDefault();
    start('preferences');
    try {
      const response = await profileApi.updatePreferences(preferences);
      updateUser(response.data);
      setPreferences(preferencesFormFrom(response.data));
      setNotice({ section: 'preferences', message: 'Your preferences have been saved.' });
    } catch (error) {
      setErrors((current) => ({ ...current, preferences: getApiErrorMessage(error) }));
    } finally {
      finish('preferences');
    }
  }

  async function changePassword(event) {
    event.preventDefault();
    if (passwords.new_password !== passwords.confirm_password) {
      setErrors((current) => ({ ...current, password: 'New password and confirmation do not match' }));
      return;
    }
    if (passwords.new_password.length < 8) {
      setErrors((current) => ({ ...current, password: 'New password must be at least 8 characters' }));
      return;
    }
    start('password');
    try {
      const response = await profileApi.changePassword(passwords);
      applyToken(response.data.token);
      setPasswords({ current_password: '', new_password: '', confirm_password: '' });
      setNotice({ section: 'security', message: 'Password changed. Your other sessions have been signed out.' });
    } catch (error) {
      setErrors((current) => ({ ...current, password: getApiErrorMessage(error) }));
    } finally {
      finish('password');
    }
  }

  async function uploadPhoto(file) {
    if (!file) return;
    if (!PHOTO_TYPES.includes(file.type)) {
      setErrors((current) => ({ ...current, photo: 'Choose a JPEG, PNG, GIF or WebP image' }));
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setErrors((current) => ({ ...current, photo: 'Profile photo must be 2 MB or smaller' }));
      return;
    }
    start('photo');
    try {
      const response = await profileApi.uploadPhoto(file);
      updateUser({ has_avatar: response.data.has_avatar });
      await refreshAvatar();
      setNotice({ section: 'profile', message: 'Profile photo updated.' });
    } catch (error) {
      setErrors((current) => ({ ...current, photo: getApiErrorMessage(error) }));
    } finally {
      finish('photo');
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function removePhoto() {
    setConfirmAction(null);
    start('photo');
    try {
      const response = await profileApi.removePhoto();
      updateUser({ has_avatar: response.data.has_avatar });
      await refreshAvatar();
      setNotice({ section: 'profile', message: 'Profile photo removed.' });
    } catch (error) {
      setErrors((current) => ({ ...current, photo: getApiErrorMessage(error) }));
    } finally {
      finish('photo');
    }
  }

  async function revokeSessions() {
    setConfirmAction(null);
    start('sessions');
    try {
      const response = await profileApi.revokeOtherSessions();
      applyToken(response.data.token);
      setNotice({ section: 'security', message: 'Other sessions have been signed out.' });
    } catch (error) {
      setErrors((current) => ({ ...current, sessions: getApiErrorMessage(error) }));
    } finally {
      finish('sessions');
    }
  }

  if (!ready) {
    return (
      <Layout>
        <div className="page-shell">
          <PageHeader
            breadcrumbs={
              <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted">
                Account <span className="text-line" aria-hidden="true">/</span>
                <span className="text-ink-soft">Settings</span>
              </span>
            }
            title="Settings"
            description="Manage your profile, security and workspace preferences."
          />
          <div className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
            <Skeleton className="h-64" />
            <div className="space-y-6">
              <Skeleton className="h-48" />
              <Skeleton className="h-96" />
            </div>
          </div>
        </div>
      </Layout>
    );
  }

  const timezoneOptions = preferences.timezone && !TIMEZONES.includes(preferences.timezone)
    ? [preferences.timezone, ...TIMEZONES]
    : TIMEZONES;

  return (
    <Layout>
      <div className="page-shell">
        <PageHeader
          breadcrumbs={
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted">
              <span>Account</span>
              <span aria-hidden="true" className="text-line">/</span>
              <span className="text-ink-soft">Settings</span>
            </nav>
          }
          title="Settings"
          description="Manage your profile, password and notification preferences. Changes apply across your workspace immediately."
          meta={
            <span className="inline-flex items-center gap-2 rounded-full border border-success/20 bg-success-soft px-3 py-1 text-xs font-semibold text-success">
              <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" />
              Signed in as {user?.email}
            </span>
          }
        />

        {errors.load && <Alert message={errors.load} />}

        <div className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
          <nav aria-label="Settings sections" className="lg:sticky lg:top-24 lg:self-start">
            <div className="card flex gap-1 overflow-x-auto p-2 lg:flex-col">
              {SECTIONS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => { setSection(item.id); setNotice(null); }}
                  aria-current={section === item.id ? 'page' : undefined}
                  className={`min-w-max rounded-control px-3 py-2.5 text-left transition lg:min-w-0 ${
                    section === item.id
                      ? 'bg-primary-soft text-primary shadow-sm'
                      : 'text-ink-soft hover:bg-muted hover:text-ink'
                  }`}
                >
                  <span className="block text-sm font-semibold">{item.label}</span>
                  <span className="hidden text-xs text-ink-muted lg:block">{item.description}</span>
                </button>
              ))}
            </div>
          </nav>

          <div className="min-w-0 space-y-6">
            {section === 'profile' && (
              <>
                {notice?.section === 'profile' && (
                  <AutoDismissAlert message={notice.message} />
                )}
                {errors.photo && <Alert message={errors.photo} />}

                <SectionCard
                  eyebrow="Profile photo"
                  title="Your photo"
                  description="Appears in the navbar, sidebar and dashboard so teammates can recognise you."
                >
                  <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                    <Avatar size="xl" />
                    <div className="min-w-0 flex-1">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept={PHOTO_TYPES.join(',')}
                        className="sr-only"
                        aria-label="Choose a profile photo"
                        onChange={(event) => uploadPhoto(event.target.files?.[0])}
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          variant="soft"
                          loading={busy.photo}
                          onClick={() => fileInputRef.current?.click()}
                        >
                          {user?.has_avatar ? 'Change photo' : 'Upload photo'}
                        </Button>
                        <Button
                          variant="ghost"
                          onClick={() => setConfirmAction('photo')}
                          disabled={!user?.has_avatar || busy.photo}
                        >
                          Remove
                        </Button>
                      </div>
                      <p className="field-hint">JPEG, PNG, GIF or WebP · maximum 2 MB</p>
                    </div>
                  </div>
                </SectionCard>

                {errors.profile && <Alert message={errors.profile} />}
                <SectionCard
                  eyebrow="Personal information"
                  title="Profile details"
                  description="Keep your contact details current so the team can reach you."
                >
                  <form onSubmit={saveProfile} className="space-y-5" noValidate>
                    <div className="grid gap-5 sm:grid-cols-2">
                      <Input
                        label="Username"
                        name="username"
                        value={profile.username}
                        onChange={(event) => setProfileField('username', event.target.value)}
                        placeholder="ava.admin"
                        hint="Optional display name. Sign in with your email address."
                        maxLength={30}
                      />
                      <Input
                        label="Phone number"
                        name="phone"
                        type="tel"
                        value={profile.phone}
                        onChange={(event) => setProfileField('phone', event.target.value)}
                        placeholder="+1 555 000 1234"
                        autoComplete="tel"
                        maxLength={40}
                      />
                      <Input
                        label="Full name"
                        name="full_name"
                        value={profile.full_name}
                        onChange={(event) => setProfileField('full_name', event.target.value)}
                        autoComplete="name"
                        maxLength={150}
                        required
                      />
                      <Input
                        label="Job title"
                        name="job_title"
                        value={profile.job_title}
                        onChange={(event) => setProfileField('job_title', event.target.value)}
                        placeholder="Support Lead"
                        maxLength={120}
                      />
                      <Textarea
                        label="Bio"
                        name="bio"
                        value={profile.bio}
                        onChange={(event) => setProfileField('bio', event.target.value)}
                        placeholder="A short note about yourself"
                        maxLength={500}
                        rows={3}
                        hint="Shown on your profile. Keep it brief."
                        className="sm:col-span-2"
                      />
                      <Input
                        label="Email address"
                        name="email"
                        type="email"
                        value={profile.email}
                        onChange={(event) => setProfileField('email', event.target.value)}
                        autoComplete="email"
                        hint="Used to sign in to your workspace."
                        maxLength={255}
                        className="sm:col-span-2"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line-soft pt-5">
                      <Button variant="ghost" onClick={cancelProfile} disabled={busy.profile}>
                        Cancel
                      </Button>
                      <Button type="submit" loading={busy.profile}>
                        Save profile
                      </Button>
                    </div>
                  </form>
                </SectionCard>
              </>
            )}

            {section === 'security' && (
              <>
                {notice?.section === 'security' && (
                  <AutoDismissAlert message={notice.message} />
                )}
                {errors.password && <Alert message={errors.password} />}
                <SectionCard
                  eyebrow="Security"
                  title="Change password"
                  description="Confirm your current password before choosing a new one."
                >
                  <form onSubmit={changePassword} className="space-y-5" noValidate>
                    <div className="grid gap-5 sm:grid-cols-1">
                      <PasswordField
                        label="Current password"
                        name="current_password"
                        value={passwords.current_password}
                        onChange={(event) => setPasswords((current) => ({ ...current, current_password: event.target.value }))}
                        autoComplete="current-password"
                        visible={visible.current}
                        onToggle={() => setVisible((current) => ({ ...current, current: !current.current }))}
                      />
                      <PasswordField
                        label="New password"
                        name="new_password"
                        value={passwords.new_password}
                        onChange={(event) => setPasswords((current) => ({ ...current, new_password: event.target.value }))}
                        autoComplete="new-password"
                        visible={visible.next}
                        onToggle={() => setVisible((current) => ({ ...current, next: !current.next }))}
                        hint="At least 8 characters and not a common password."
                      />
                      <PasswordField
                        label="Confirm new password"
                        name="confirm_password"
                        value={passwords.confirm_password}
                        onChange={(event) => setPasswords((current) => ({ ...current, confirm_password: event.target.value }))}
                        autoComplete="new-password"
                        visible={visible.confirm}
                        onToggle={() => setVisible((current) => ({ ...current, confirm: !current.confirm }))}
                      />
                    </div>
                    <div className="flex justify-end border-t border-line-soft pt-5">
                      <Button type="submit" loading={busy.password}>
                        Update password
                      </Button>
                    </div>
                  </form>
                </SectionCard>

                {errors.sessions && <Alert message={errors.sessions} />}
                <SectionCard
                  eyebrow="Sessions"
                  title="Active sessions"
                  description="Tokens are issued per device. Revoke the others if you suspect someone else has access."
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="text-sm text-ink-soft">
                      <p className="font-semibold text-ink">This device stays signed in</p>
                      <p className="mt-1 text-xs text-ink-muted">
                        Session length is controlled in Preferences. Changing your password also ends other sessions.
                      </p>
                    </div>
                    <Button variant="ghost" onClick={() => setConfirmAction('sessions')} loading={busy.sessions}>
                      Sign out other devices
                    </Button>
                  </div>
                </SectionCard>
              </>
            )}

            {section === 'preferences' && (
              <>
                {notice?.section === 'preferences' && (
                  <AutoDismissAlert message={notice.message} />
                )}
                {errors.preferences && <Alert message={errors.preferences} />}
                <form onSubmit={savePreferences} className="space-y-6">
                  <SectionCard
                    eyebrow="Notifications"
                    title="Email notifications"
                    description="Choose which updates are sent to your inbox."
                  >
                    <div className="grid gap-3">
                      <Toggle
                        id="email_notifications"
                        label="Email notifications"
                        description="Master switch for all email updates."
                        checked={preferences.email_notifications}
                        onChange={(value) => setPreferenceField('email_notifications', value)}
                        disabled={busy.preferences}
                      />
                      <Toggle
                        id="notify_ticket_assigned"
                        label="Ticket assignments"
                        description="When a ticket is assigned to you."
                        checked={preferences.notify_ticket_assigned}
                        onChange={(value) => setPreferenceField('notify_ticket_assigned', value)}
                        disabled={busy.preferences || !preferences.email_notifications}
                      />
                      <Toggle
                        id="notify_ticket_message"
                        label="New replies"
                        description="When a customer replies on one of your tickets."
                        checked={preferences.notify_ticket_message}
                        onChange={(value) => setPreferenceField('notify_ticket_message', value)}
                        disabled={busy.preferences || !preferences.email_notifications}
                      />
                      <Toggle
                        id="notify_sla_breach"
                        label="SLA breaches"
                        description="When a ticket misses its response or resolution target."
                        checked={preferences.notify_sla_breach}
                        onChange={(value) => setPreferenceField('notify_sla_breach', value)}
                        disabled={busy.preferences || !preferences.email_notifications}
                      />
                      <Toggle
                        id="weekly_digest"
                        label="Weekly digest"
                        description="A summary of workspace activity each week."
                        checked={preferences.weekly_digest}
                        onChange={(value) => setPreferenceField('weekly_digest', value)}
                        disabled={busy.preferences || !preferences.email_notifications}
                      />
                    </div>
                  </SectionCard>

                  <SectionCard
                    eyebrow="Workspace"
                    title="Locale & session"
                    description="Set your timezone, language and maximum session length."
                  >
                    <div className="grid gap-5 sm:grid-cols-2">
                      <Select
                        label="Timezone"
                        name="timezone"
                        value={preferences.timezone}
                        onChange={(event) => setPreferenceField('timezone', event.target.value)}
                        hint="Used for dates displayed in your workspace."
                      >
                        {timezoneOptions.map((tz) => <option key={tz} value={tz}>{tz}</option>)}
                      </Select>
                      <Select
                        label="Language"
                        name="locale"
                        value={preferences.locale}
                        onChange={(event) => setPreferenceField('locale', event.target.value)}
                      >
                        <option value="en">English</option>
                        <option value="en-AU">English (Australia)</option>
                        <option value="en-GB">English (UK)</option>
                        <option value="es">Español</option>
                        <option value="fr">Français</option>
                        <option value="de">Deutsch</option>
                        <option value="pt">Português</option>
                      </Select>
                      <Select
                        label="Session timeout"
                        name="session_timeout_minutes"
                        value={preferences.session_timeout_minutes}
                        onChange={(event) => setPreferenceField('session_timeout_minutes', Number(event.target.value))}
                        hint="Shorter is more secure; you will be asked to sign in again."
                        className="sm:col-span-2"
                      >
                        {TIMEOUTS.map((option) => (
                          <option key={option.value} value={option.value}>{option.label}</option>
                        ))}
                      </Select>
                    </div>
                    <div className="mt-5 flex justify-end border-t border-line-soft pt-5">
                      <Button type="submit" loading={busy.preferences}>
                        Save preferences
                      </Button>
                    </div>
                  </SectionCard>
                </form>
              </>
            )}

            {section === 'billing' && (
              <SectionCard
                eyebrow="Billing"
                title="Plan and invoices"
                description="Billing details for this HelpDesk Lite workspace."
              >
                <div className="flex flex-col gap-3 rounded-control border border-line-soft bg-muted/40 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink">No subscription is connected</p>
                    <p className="mt-1 text-xs leading-5 text-ink-muted">
                      This self-hosted workspace does not have a paid plan or invoices. Billing can be
                      enabled by your deployment administrator.
                    </p>
                  </div>
                  <span className="inline-flex shrink-0 items-center rounded-full border border-line bg-surface px-2.5 py-1 text-xs font-semibold text-ink-muted">
                    Self-hosted
                  </span>
                </div>
              </SectionCard>
            )}
          </div>
        </div>

        <ConfirmDialog
          open={confirmAction === 'photo'}
          title="Remove profile photo?"
          description="Your initials will be shown instead. You can upload a new photo at any time."
          confirmLabel="Remove photo"
          busy={busy.photo}
          onConfirm={removePhoto}
          onClose={() => setConfirmAction(null)}
        />
        <ConfirmDialog
          open={confirmAction === 'sessions'}
          title="Sign out other devices?"
          description="All other sessions will be ended immediately. This device stays signed in."
          confirmLabel="Sign out others"
          busy={busy.sessions}
          onConfirm={revokeSessions}
          onClose={() => setConfirmAction(null)}
        />
      </div>
    </Layout>
  );
}
