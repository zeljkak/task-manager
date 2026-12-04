import { useEffect, useState } from "react";
import {createPortal} from "react-dom";
import {useNavigate, useOutletContext} from "react-router-dom";
import {deleteAccount} from "../services/userService.js";
import {getAllUsers} from "../services/adminService.js";
import {useAuth} from "../context/useAuth.js";
import ChangePasswordComponent from "../components/ChangePasswordComponent.jsx";
import ManageUsersComponent from "../components/ManageUsersComponent.jsx";
import ActivityLogsComponent from "../components/ActivityLogsComponent.jsx"
import {useTheme} from "../context/ThemeContext.jsx";
import ThemeIcon from "../components/icons/ThemeIcon.jsx";
import { isAdmin } from "../utils/permissions.js";

export default function Settings() {
  const navigate = useNavigate();
  const { user, logoutUser } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const {isMobile} = useOutletContext();
  
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [showChangePassword, setShowChangePassword] = useState(false);
  const [showDeactivateModal, setShowDeactivateModal] = useState(false);
  const [showUsers, setShowUsers] = useState(false);
  const [showLogs, setShowLogs] = useState(false);
  const [usersList, setUsersList] = useState([]);
  const [logsList, setLogsList] = useState([]);


  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => {
      setError("");
    }, 5000);
    return () => clearTimeout(timer);
  }, [error]);

  const handleDeactivateAccount = async () => {
    try {
      setLoading(true);
      await deleteAccount();
      await logoutUser();
      navigate("/login");
    } catch (err) {
      setError(err.response?.data?.error || "Failed to deactivate account.");
      setLoading(false);
      setShowDeactivateModal(false);
      setShowUsers(false);
      setShowLogs(false);
    }
  };

  const handleManageUsersClick = async () => {
    try {
      setLoading(true);
      const response = await getAllUsers();
      setUsersList(response.data.users || []);
      setShowUsers(true);
    } catch (err) {
      setError(err.response?.data?.error || "Failed to fetch users.");
    } finally {
      setLoading(false);
    }
  };

  const handleActivityLogsClick = () => {
      setShowLogs(true);
  };

  return (
    <div id="settings-div">
      <h2>Settings</h2>
      <hr />

      <>
        <button type="button" id={"theme-button"} onClick={toggleTheme}>
          Theme: <ThemeIcon currentTheme={theme} />
        </button>

        {!showChangePassword ? (
          <button onClick={() => setShowChangePassword(true)}>
            Change Password
          </button>
        ) : (
          <ChangePasswordComponent onCancel={() => setShowChangePassword(false)} />
        )}

        <button onClick={() => setShowDeactivateModal(true)}>
          Deactivate Account
        </button>

        {isAdmin(user) && (
            !showUsers ? (
              <button onClick={handleManageUsersClick}>
                Manage Users
              </button>
            ) : (
              <ManageUsersComponent users={usersList} onCancel={() => setShowUsers(false)}/>
            )
        )}

        {isAdmin(user) && (
            !showLogs ? (
              <button onClick={handleActivityLogsClick}>
                Activity Logs
              </button>
            ) : (
              <ActivityLogsComponent isMobile={isMobile}
                   onCancel={() => setShowLogs(false)}/>
            )
        )}

        {loading && (
          <div className="spinner">
            <p className="loading">Loading settings...</p>
          </div>
        )}

        {message && <p className="message">{message}</p>}
        {error && (
          <div className="error-message not-centered-text" style={{height: "initial", padding: "6px"}}>
            <p className="error">{error}</p>
          </div>
        )}
      </>

      {showDeactivateModal &&
        createPortal(
          <div className="confirmation-overlay">
            <div className="confirmation-div">
              <p>Are you sure you want to deactivate your account?</p>
              <div className="confirmation-actions">
                <button type="button" className="positive"
                  onClick={handleDeactivateAccount}
                >
                  Yes
                </button>
                <button type="button" className="negative"
                  onClick={() => setShowDeactivateModal(false)}
                >
                  No
                </button>
              </div>
            </div>
          </div>,
          document.getElementById("content") || document.body
        )}

    </div>
  );
}