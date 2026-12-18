
import { useCallback, useEffect, useRef, useState } from "react";
import { profileAPI } from "../Services/api";
import "../Styles/Profile.css";

function getUserId(user) {
  try {
    const session = JSON.parse(localStorage.getItem("achievoSession"));

    return (
      user?.id ||
      user?.email ||
      session?.id ||
      session?.email ||
      session?.name ||
      user?.name ||
      "guest"
    );
  } catch {
    return user?.id || user?.email || user?.name || "guest";
  }
}

function normalizeProfile(data, user) {
  const profile = data?.profile || data || {};

  const session = (() => {
    try {
      return JSON.parse(localStorage.getItem("achievoSession") || "{}");
    } catch {
      return {};
    }
  })();

  return {
    username:
      profile.username ||
      profile.name ||
      session.username ||
      session.user?.username ||
      user?.username ||
      user?.name ||
      "Achievo Learner",

    email: profile.email || session.email || user?.email || "",
    bio: profile.bio || "",
    avatar: profile.avatar || profile.profile_picture || "",
  };
}


export default function Profile({ user }) {
  const userId = getUserId(user);
  const fileInputRef = useRef(null);

  const [profile, setProfile] = useState(() =>
    normalizeProfile({}, user)
  );

  const [editForm, setEditForm] = useState({
    username: "",
    bio: "",
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showEdit, setShowEdit] = useState(false);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadProfile = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const data = await profileAPI.getProfile(userId);
      const result = normalizeProfile(data, user);

      setProfile(result);

      setEditForm({
        username: result.username,
        bio: result.bio,
      });
    } catch (err) {
      setError(err.message || "Unable to load your profile.");
    } finally {
      setLoading(false);
    }
  }, [userId, user]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const saveProfileData = async (updatedProfile) => {
    const payload = {
      user_id: userId,
      username: updatedProfile.username,
      email: updatedProfile.email,
      bio: updatedProfile.bio,
      avatar: updatedProfile.avatar,
    };

    await profileAPI.updateProfile({
      username: updatedProfile.username,
      bio: updatedProfile.bio,
      avatar: updatedProfile.avatar,
});
    setProfile(updatedProfile);
  };

  const openEditProfile = () => {
    setEditForm({
      username: profile.username,
      bio: profile.bio,
    });

    setShowEdit(true);
    setError("");
    setNotice("");
  };

  const handleEditChange = (event) => {
    const { name, value } = event.target;

    setEditForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const saveProfile = async (event) => {
    event.preventDefault();

    if (!editForm.username.trim()) {
      setError("Please enter a username.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setNotice("");

      const updatedProfile = {
        ...profile,
        username: editForm.username.trim(),
        bio: editForm.bio.trim(),
      };

      await saveProfileData(updatedProfile);

      setShowEdit(false);
      setNotice("Your profile has been updated!");
    } catch (err) {
      setError(err.message || "Could not update your profile.");
    } finally {
      setSaving(false);
    }
  };

  const handleImageChange = async (event) => {
    const file = event.target.files?.[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError("Please select a valid image file.");
      event.target.value = "";
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setError("Please choose an image smaller than 2 MB.");
      event.target.value = "";
      return;
    }

    try {
      setSaving(true);
      setError("");
      setNotice("");

      const reader = new FileReader();

      reader.onload = async () => {
        try {
          const updatedProfile = {
            ...profile,
            avatar: reader.result,
          };

          await saveProfileData(updatedProfile);
          setNotice("Profile picture updated!");
        } catch (err) {
          setError(err.message || "Could not save your profile picture.");
        } finally {
          setSaving(false);
          event.target.value = "";
        }
      };

      reader.onerror = () => {
        setError("Could not read the selected image.");
        setSaving(false);
        event.target.value = "";
      };

      reader.readAsDataURL(file);
    } catch (err) {
      setError(err.message || "Could not update your picture.");
      setSaving(false);
    }
  };

  const initials = profile.username
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase() || "A";

  if (loading) {
    return (
      <main className="Profile-page">
        <div className="Profile-loading">
          <div className="Profile-spinner" />
          <p>Loading your Achievo profile...</p>
        </div>
      </main>
    );
  }

  return (
    <main className="Profile-page">
      <section className="Profile-heading">
        <div>
          <p className="Profile-eyebrow">YOUR PERSONAL SPACE</p>

          <h1>
            Profile    <span>✦</span>
          </h1>

          <p>
            Your personal profile and learning journey.
          </p>
        </div>

        <button
          className="Profile-edit-btn"
          onClick={openEditProfile}
        >
          ✎ Edit Profile
        </button>
      </section>

      {error && (
        <div className="Profile-alert error" role="alert">
          <span>{error}</span>
          <button onClick={() => setError("")}>×</button>
        </div>
      )}

      {notice && (
        <div className="Profile-alert success" role="status">
          <span>{notice}</span>
          <button onClick={() => setNotice("")}>×</button>
        </div>
      )}

      <section className="Profile-profile-card">
        <div className="profile-cover">
          <span>ACHIEVO MEMBER</span>
          <div className="cover-decoration">✦</div>
        </div>

        <div className="profile-main">
          <div className="profile-avatar-section">
            <div className="profile-avatar">
              {profile.avatar ? (
                <img src={profile.avatar} alt="Profile" />
              ) : (
                <span>{initials}</span>
              )}
            </div>

            <button
              className="avatar-edit-btn"
              onClick={() => fileInputRef.current?.click()}
              disabled={saving}
              title="Change profile picture"
            >
              📷
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              hidden
              onChange={handleImageChange}
            />
          </div>

          <div className="profile-details">
            <h2>{profile.username}</h2>

            {profile.email && (
              <p className="profile-email">{profile.email}</p>
            )}

            <p className="profile-bio">
              {profile.bio || "Learning something new every day. ✨"}
            </p>

            <span className="profile-member-tag">
              <span>✦</span> Achievo Learner
            </span>
          </div>
        </div>
      </section>

      {showEdit && (
        <div
          className="Profile-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) {
              setShowEdit(false);
            }
          }}
        >
          <form
            className="Profile-modal"
            onSubmit={saveProfile}
          >
            <div className="Profile-modal-heading">
              <div>
                <p className="Profile-eyebrow">YOUR IDENTITY</p>
                <h2>Edit Profile</h2>
              </div>

              <button
                type="button"
                onClick={() => setShowEdit(false)}
                disabled={saving}
              >
                ×
              </button>
            </div>

            <label>
              Username
              <input
                name="username"
                value={editForm.username}
                onChange={handleEditChange}
                maxLength="40"
                required
                placeholder="Enter your username"
              />
            </label>

            <label>
              About me
              <textarea
                name="bio"
                value={editForm.bio}
                onChange={handleEditChange}
                maxLength="250"
                rows="4"
                placeholder="Tell something about yourself..."
              />
            </label>

            <div className="Profile-modal-actions">
              <button
                type="button"
                className="Profile-cancel-btn"
                onClick={() => setShowEdit(false)}
                disabled={saving}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="Profile-add-btn"
                disabled={saving}
              >
                {saving ? "Saving..." : "Save Profile"}
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
