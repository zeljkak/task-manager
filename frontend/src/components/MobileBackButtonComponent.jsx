import BackIcon from "./icons/BackIcon.jsx";

export default function MobileBackButtonComponent({
  isMobile, onClick }) {

  if (!isMobile) return null;

  const size = isMobile ? 34 : 24;

  return (
    <button type="button" className="submenu-back-button" onClick={onClick}>
      <BackIcon size={size} />
    </button>
  );
}