import { useEffect, useRef, useMemo } from "react";
import tippy from "tippy.js";

const AVATAR_COLORS = [
    "#2563eb",
    "#7c3aed",
    "#db2777",
    "#dc2626",
    "#ea580c",
    "#059669",
    "#0d9488",
    "#0284c7",
    "#4f46e5",
    "#9333ea",
    "#ad7455",
    "#40c947",
    "#db9ad6",
    "#e06781",
];

function getInitials(firstName = "", lastName = "") {
    const first = firstName?.trim()?.[0] || "";
    const last = lastName?.trim()?.[0] || "";
    return `${first}${last}`.toUpperCase() || "?";
}

function getBackgroundColor(seed) {
    if (!seed) {
        return AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
    }
    let hash = 0;
    const str = String(seed);
    for (let i = 0; i < str.length; i++) {
        hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

function UserAvatarComponent({ user, size, isMobile }) {
    const avatarRef = useRef(null);

    const fullName = `${user?.firstName || ""} ${user?.lastName || ""}`.trim();
    const initials = getInitials(user?.firstName, user?.lastName);

    const posX = user?.avatar?.posX ?? 50;
    const posY = user?.avatar?.posY ?? 50;

    // deterministic per user ID/name so it doesn't flash new colors on re-renders
    const bgColor = useMemo(
        () => getBackgroundColor(user?.id ?? fullName),
        [user?.id, fullName]
    );

    useEffect(() => {
        if (!avatarRef.current || !fullName) return;

        const instance = tippy(avatarRef.current, {
            content: fullName,
            placement: "top",
            trigger: isMobile ? "click" : "mouseenter focus",
            hideOnClick: true,
        });

        return () => {
            instance.destroy();
        };
    }, [fullName, isMobile]);

    if (user?.avatar?.fileUrl) {
        return (
            <img ref={avatarRef} src={user.avatar.fileUrl}
                alt={fullName} className="user-avatar-img"
                style={{ width: size, height: size, objectPosition: `${posX}% ${posY}%`, }}
            />
        );
    }

    return (
        <svg ref={avatarRef} width={size} height={size}
            viewBox={`0 0 ${size} ${size}`} aria-label={fullName}
            className="user-avatar-initials" role="img"
        >
            <circle cx={size / 2} cy={size / 2} r={size / 2} fill={bgColor} />
            <text x="50%" y="50%" textAnchor="middle"
                dominantBaseline="central" fill="#ffffff"
                fontSize={Math.round(size * 0.6)}
                fontWeight="600" fontFamily="inherit"
            >
                {initials}
            </text>
        </svg>
    );
}

export default UserAvatarComponent;