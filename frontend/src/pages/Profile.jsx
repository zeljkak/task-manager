import { useEffect, useState, useRef } from "react";
import { getProfile, updateUser, uploadAvatar, updateAvatarPosition } from "../services/userService.js";
import { deleteAttachment } from "../services/attachmentService.js";
import {useOutletContext} from "react-router-dom";

export default function Profile() {
  const { refreshDropdowns } = useOutletContext();
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isUpdateError, setIsUpdateError] = useState(false);

  const [user, setUser] = useState(null);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [posX, setPosX] = useState(50);
  const [posY, setPosY] = useState(50);
  const [isDragging, setIsDragging] = useState(false);

  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [removingAvatar, setRemovingAvatar] = useState(false);
  const fileInputRef = useRef(null);

  const dragStateRef = useRef({
    active: false,
    startX: 0,
    startY: 0,
    initialPosX: 50,
    initialPosY: 50,
    currentX: 50,
    currentY: 50,
  });

  const messageRef = useRef(null);
  const errorRef = useRef(null);

  const avatar = user?.avatar ?? null;
  const avatarUrl = avatar?.fileUrl ?? user?.avatarUrl ?? "";

  useEffect(() => {
    setLoading(true);
    setError("");
    setIsUpdateError(false);

    getProfile()
      .then(data => {
        const loadedUser = data.data.user;
        setUser(loadedUser);
        setFirstName(loadedUser.firstName ?? "");
        setLastName(loadedUser.lastName ?? "");
        setPosX(loadedUser.avatar?.posX ?? 50);
        setPosY(loadedUser.avatar?.posY ?? 50);
      })
      .catch(err => {
        console.error("Failed to load profile:", err);
        setIsUpdateError(false);
        setError(err.response?.data?.error || "Failed to load profile");
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    if (!message) return;

    messageRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    messageRef.current?.focus({ preventScroll: true });

    const timer = setTimeout(() => {
      setMessage("");
    }, 3000);

    return () => clearTimeout(timer);
  }, [message]);

  useEffect(() => {
    if (!error) return;

    errorRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    errorRef.current?.focus({ preventScroll: true });

    if (!isUpdateError) return;

    const timer = setTimeout(() => {
      setError("");
      setIsUpdateError(false);
    }, 3000);

    return () => clearTimeout(timer);
  }, [error, isUpdateError]);

  const persistPosition = (nextX, nextY) => {
    if (!user?.avatar?.id) return;

    const prevX = user.avatar?.posX ?? 50;
    const prevY = user.avatar?.posY ?? 50;
    if (nextX === prevX && nextY === prevY) return;

    setMessage("");
    setError("");
    setIsUpdateError(false);

    updateAvatarPosition({
      attachmentId: user.avatar.id,
      posX: nextX,
      posY: nextY,
    })
      .then((res) => {
        const updatedUser = res.data?.user ?? {
          ...user,
          avatar: {
            ...user.avatar,
            posX: nextX,
            posY: nextY,
          },
        };
        setUser(updatedUser);
        setPosX(updatedUser.avatar?.posX ?? nextX);
        setPosY(updatedUser.avatar?.posY ?? nextY);
        refreshDropdowns?.();
        setMessage("Photo position saved.");
      })
      .catch((err) => {
        console.error("Failed to save photo position:", err);
        setIsUpdateError(true);
        setError(err.response?.data?.error || "Failed to save photo position");
        setPosX(prevX);
        setPosY(prevY);
      });
  };

  const handleAvatarPointerDown = (e) => {
    if (!avatarUrl || uploadingAvatar) return;

    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);

    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      initialPosX: posX,
      initialPosY: posY,
      currentX: posX,
      currentY: posY,
    };
    setIsDragging(true);
  };

  const handleAvatarPointerMove = (e) => {
    const drag = dragStateRef.current;
    if (!drag.active) return;

    // sensitivity factor translates pixel drag distance into percentage position
    const sensitivity = 0.5;
    const deltaX = (e.clientX - drag.startX) * sensitivity;
    const deltaY = (e.clientY - drag.startY) * sensitivity;

    const nextX = Math.max(0, Math.min(100, Math.round(drag.initialPosX - deltaX)));
    const nextY = Math.max(0, Math.min(100, Math.round(drag.initialPosY - deltaY)));

    drag.currentX = nextX;
    drag.currentY = nextY;
    setPosX(nextX);
    setPosY(nextY);
  };

  const handleAvatarPointerUp = (e) => {
    const drag = dragStateRef.current;
    if (!drag.active) return;

    drag.active = false;
    setIsDragging(false);

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    persistPosition(drag.currentX, drag.currentY);
  };

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    const previousAvatarId = user.avatar?.id;

    setMessage("");
    setError("");
    setIsUpdateError(false);
    setUploadingAvatar(true);

    try {
      const res = await uploadAvatar(file);
      const payload = res.data;

      let nextUser = user;
      if (payload?.user) {
        nextUser = payload.user;
      } else if (payload?.avatar) {
        nextUser = { ...user, avatar: payload.avatar };
      }

      setUser(nextUser);
      setPosX(nextUser.avatar?.posX ?? 50);
      setPosY(nextUser.avatar?.posY ?? 50);

      if (previousAvatarId && previousAvatarId !== nextUser.avatar?.id) {
        try {
          await deleteAttachment(previousAvatarId);
        } catch (delErr) {
          console.error("Failed to delete previous avatar:", delErr);
        }
      }

      await refreshDropdowns?.();
      setMessage("Profile photo updated.");
    } catch (err) {
      console.error("Failed to upload profile photo:", err);
      setIsUpdateError(true);
      setError(err.response?.data?.error || "Failed to upload profile photo");
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleRemoveAvatar = async () => {
    const avatarId = user?.avatar?.id;
    if (!avatarId || removingAvatar || uploadingAvatar) return;

    setMessage("");
    setError("");
    setIsUpdateError(false);
    setRemovingAvatar(true);

    try {
      await deleteAttachment(avatarId);

      setUser((prev) =>
        prev
          ? {
              ...prev,
              avatar: null,
              avatarUrl: null,
            }
          : prev
      );
      setPosX(50);
      setPosY(50);
      await refreshDropdowns?.();
      setMessage("Profile photo removed.");
    } catch (err) {
      console.error("Failed to remove profile photo:", err);
      setIsUpdateError(true);
      setError(err.response?.data?.error || "Failed to remove profile photo");
    } finally {
      setRemovingAvatar(false);
    }
  };

  const handleFieldBlur = (field, value) => {
    if (!user) return;

    const previousValue = user[field] ?? "";
    const trimmedValue = value.trim();
    if (trimmedValue === previousValue) return;

    setMessage("");
    setError("");
    setIsUpdateError(false);

    updateUser({ [field]: trimmedValue })
      .then((res) => {
        const updatedUser = res.data?.user ?? { ...user, [field]: trimmedValue };
        setUser(updatedUser);
        if (field === "firstName") setFirstName(updatedUser.firstName ?? "");
        if (field === "lastName") setLastName(updatedUser.lastName ?? "");
        setMessage("Profile updated.");
      })
      .catch((err) => {
        console.error(`Failed to update ${field}:`, err);
        setIsUpdateError(true);
        setError(err.response?.data?.error || `Failed to update ${field}`);
        if (field === "firstName") setFirstName(previousValue);
        if (field === "lastName") setLastName(previousValue);
      });
  };

  return (
    <div id="profile">
      <h2>Profile</h2>
      <hr />

      {loading ? (
        <div className="spinner">
          <p className="loading">Loading profile...</p>
        </div>
      ) : error && !user ? (
        <div className="error-message">
          <p ref={errorRef} tabIndex={-1} className="error">{error}</p>
        </div>
      ) : (
        <>
          {message && <p ref={messageRef} tabIndex={-1} className="message">{message}</p>}
          {error &&
            <div className="error-message">
              <p ref={errorRef} tabIndex={-1} className="error">{error}</p>
            </div>
          }

          {user && (
            <div className={"profile-info"}>
              <div className={"user-data"}>
                <h2>First Name</h2>
                <input type="text" value={firstName} id={"first-name-input"}
                  onChange={(e) => setFirstName(e.target.value)}
                  onBlur={() => handleFieldBlur("firstName", firstName)}
                />
                <br />
                <h2>Last Name</h2>
                <input type="text" value={lastName} id={"last-name-input"}
                  onChange={(e) => setLastName(e.target.value)}
                  onBlur={() => handleFieldBlur("lastName", lastName)}
                />
                <br />
                <h2>Email</h2>
                <p>
                  {user.email}
                </p><br />
                <h2>Join Date</h2>
                <p>
                  {new Date(user.createdAt).toLocaleDateString("en-GB").replaceAll("/", ".").concat(".")}
                </p>
              </div>
              <div className={"user-avatar"}>
                {avatarUrl ? (
                  <>
                    <img src={avatarUrl} alt={`${firstName} ${lastName}`.trim() || "Profile photo"}
                      draggable={false} onPointerDown={handleAvatarPointerDown}
                      onPointerMove={handleAvatarPointerMove} onPointerUp={handleAvatarPointerUp}
                      onPointerCancel={handleAvatarPointerUp}
                      style={{
                        objectPosition: `${posX}% ${posY}%`,
                        cursor: isDragging ? "grabbing" : "grab",
                        touchAction: "none",
                        userSelect: "none",
                      }}
                    />

                    <span className="avatar-hint">Drag photo to reposition</span>

                  </>
                ) : (
                  <p>No profile photo yet</p>
                )}

                <input ref={fileInputRef} type="file" style={{ display: "none" }}
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleAvatarChange} disabled={uploadingAvatar}
                />

                <div id={"avatar-buttons"}>
                  <button type="button" id={"add-avatar"} disabled={uploadingAvatar}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {uploadingAvatar ? "Uploading..." : avatarUrl ? "Change photo" : "Add photo"}
                  </button>

                  {avatarUrl && user?.avatar?.id && (
                    <button
                      type="button"
                      id={"remove-avatar"}
                      disabled={uploadingAvatar || removingAvatar}
                      onClick={handleRemoveAvatar}
                    >
                      {removingAvatar ? "Removing..." : "Remove"}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}