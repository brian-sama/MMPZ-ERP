import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { LogOut, User, BarChart3, ExternalLink } from 'lucide-react';
import axios from 'axios';
import API_BASE from '../apiConfig';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { formatRoleLabel } from '../accessControl';
import { getNavigationForUser, isGovernanceRoute } from '../navigationConfig';

const MAX_AVATAR_UPLOAD_BYTES = 10 * 1024 * 1024;
const AVATAR_MAX_DIMENSION = 1200;

const compressAvatarImage = (file) =>
    new Promise((resolve, reject) => {
        if (!file.type?.startsWith('image/')) {
            reject(new Error('Please choose an image file.'));
            return;
        }

        const objectUrl = URL.createObjectURL(file);
        const image = new Image();

        image.onload = () => {
            URL.revokeObjectURL(objectUrl);
            const scale = Math.min(1, AVATAR_MAX_DIMENSION / Math.max(image.width, image.height));
            const width = Math.max(1, Math.round(image.width * scale));
            const height = Math.max(1, Math.round(image.height * scale));
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const context = canvas.getContext('2d');
            context.drawImage(image, 0, 0, width, height);

            canvas.toBlob(
                (blob) => {
                    if (!blob) {
                        reject(new Error('Unable to prepare this image for upload.'));
                        return;
                    }
                    const compressed = new File(
                        [blob],
                        file.name.replace(/\.[^.]+$/, '.jpg') || 'avatar.jpg',
                        { type: 'image/jpeg', lastModified: Date.now() }
                    );
                    resolve(compressed.size < file.size ? compressed : file);
                },
                'image/jpeg',
                0.82
            );
        };

        image.onerror = () => {
            URL.revokeObjectURL(objectUrl);
            reject(new Error('Unable to read this image file.'));
        };

        image.src = objectUrl;
    });

function AppSwitcher({ token }) {
    const [switchError, setSwitchError] = React.useState("");
    const [switching, setSwitching] = React.useState(false);

    const handleSwitch = async () => {
        if (switching || !token) return;
        setSwitchError("");
        setSwitching(true);
        try {
            const res = await fetch('/api/auth/handoff', {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}` },
            });
            if (!res.ok) throw new Error('handoff_failed');
            const data = await res.json();
            window.location.href = data.handoffUrl;
        } catch {
            setSwitchError("Compass sign-in could not be completed. Try again.");
            setSwitching(false);
        }
    };

    return (
        <div style={{ padding: '8px 12px 4px', borderTop: '1px solid var(--border-color, rgba(255,255,255,0.08))' }}>
            <div style={{ fontSize: '9px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: '6px', paddingLeft: '2px', fontWeight: 600 }}>
                Apps
            </div>
            <button
                type="button"
                onClick={handleSwitch}
                disabled={switching || !token}
                title="Switch to M&E Compass"
                className="sidebar-nav-item"
                style={{ width: '100%', cursor: switching ? 'wait' : 'pointer', opacity: switching ? 0.6 : 1, background: 'none', border: 'none', textAlign: 'left' }}
            >
                <BarChart3 size={18} className="sidebar-nav-icon" />
                <span style={{ flex: 1 }}>{switching ? 'Switching…' : 'M&E Compass'}</span>
                <ExternalLink size={12} style={{ opacity: 0.4, flexShrink: 0 }} />
            </button>
            {switchError && <p role="alert">{switchError}</p>}
            {import.meta.env.VITE_SEREVO_URL && <a className="sidebar-nav-item" href={import.meta.env.VITE_SEREVO_URL}>
              <img src="/serevo.png" width="20" height="20" alt="" /> Serevo</a>}
        </div>
    );
}

export default function Sidebar({ pendingCount, mobileOpen = false, onNavigate }) {
    const { user, token, updateUserProfile, logout } = useAuth();
    const { theme } = useTheme();
    const navigate = useNavigate();
    const [updating, setUpdating] = React.useState(false);
    
    const initial = (user?.name || 'U')[0].toUpperCase();
    const navGroups = getNavigationForUser(user);
    const displayTitle = user?.identity?.displayTitle || user?.job_title || formatRoleLabel(user?.role_code);
    const department = user?.identity?.department || user?.department || 'MMPZ';

    const doLogout = () => {
        logout();
        navigate('/login');
    };

    const fileInputRef = React.useRef(null);

    const handleAvatarClick = () => {
        if (updating) return;
        fileInputRef.current?.click();
    };

    const handleFileChange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        setUpdating(true);
        try {
            const uploadFile = await compressAvatarImage(file);
            if (uploadFile.size > MAX_AVATAR_UPLOAD_BYTES) {
                throw new Error('Profile picture is too large. Please choose an image under 10MB.');
            }

            const formData = new FormData();
            formData.append('avatar', uploadFile);

            const res = await axios.post(`${API_BASE}/me/upload-avatar`, formData);
            updateUserProfile({ profile_picture_url: res.data.url });
        } catch (err) {
            console.error('Upload error:', err);
            alert(err.response?.data?.error || err.message || "Failed to upload profile picture");
        } finally {
            setUpdating(false);
            e.target.value = '';
        }
    };

    return (
        <aside className={`erp-sidebar${mobileOpen ? ' mobile-open' : ''}`}>
            <div className="sidebar-brand">
                <div className="sidebar-brand-logo">
                    <img src="/mmpz-logo.png" alt="MMPZ Logo" />
                </div>
                <div className="sidebar-brand-text">
                    <div className="sidebar-brand-title">MMPZ ERP</div>
                    <div className="sidebar-brand-sub">Operations Platform</div>
                </div>
            </div>

            <nav className="sidebar-nav">
                {navGroups.map((group) => (
                    <div key={group.group}>
                        <div className="sidebar-nav-label">{group.group}</div>
                        {group.items.map((item) => {
                            const Icon = item.icon;
                            const isApprovals = isGovernanceRoute(item.to);
                            return (
                                <NavLink
                                    key={item.to}
                                    to={item.to}
                                    onClick={onNavigate}
                                    className={({ isActive }) =>
                                        `sidebar-nav-item${isActive ? ' active' : ''}`
                                    }
                                >
                                    <Icon className="sidebar-nav-icon" size={18} />
                                    <span>{item.label}</span>
                                    {isApprovals && pendingCount > 0 && (
                                        <span className="sidebar-nav-badge">
                                            {pendingCount > 99 ? '99+' : pendingCount}
                                        </span>
                                    )}
                                </NavLink>
                            );
                        })}
                    </div>
                ))}
            </nav>
            <AppSwitcher token={token} />
            <div className="sidebar-footer">
                <input 
                    type="file" 
                    ref={fileInputRef} 
                    onChange={handleFileChange} 
                    accept="image/*" 
                    style={{ display: 'none' }} 
                />
                <div
                    className="sidebar-user"
                    role="button"
                    aria-label="User Profile"
                    title="Upload Profile Picture"
                    onClick={handleAvatarClick}
                    style={{ cursor: updating ? 'wait' : 'pointer' }}
                >
                    {(user?.profile_picture_url || user?.avatarUrl) ? (
                        <div className="sidebar-avatar-container">
                            <img 
                                src={(user.profile_picture_url || user.avatarUrl).startsWith('http') ? (user.profile_picture_url || user.avatarUrl) : `${(user.profile_picture_url || user.avatarUrl).startsWith('/') ? '' : '/'}${user.profile_picture_url || user.avatarUrl}`} 
                                alt={user?.name || 'User'} 
                                className="sidebar-user-avatar" 
                            />
                            <div className="sidebar-avatar-overlay">Edit</div>
                        </div>
                    ) : (
                        <div className="sidebar-user-avatar">
                            {initial}
                            <div className="sidebar-avatar-overlay">Edit</div>
                        </div>
                    )}
                    <div className="sidebar-user-info">
                        <div className="sidebar-user-name">{user?.name}</div>
                        <div className="sidebar-user-role">{displayTitle}</div>
                        <div className="sidebar-user-position" style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                            {department}
                        </div>
                    </div>
                </div>
                
                <div 
                    className="sidebar-logout-wrapper"
                    onClick={doLogout}
                    role="button"
                    title="Sign out"
                >
                    <LogOut size={16} />
                    <span>Sign Out</span>
                </div>
            </div>
        </aside>
    );
}
