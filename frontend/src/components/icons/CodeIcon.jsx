import CodeSvg from "../../assets/icons/code.svg?react";

function CodeIcon({ size }) {
    const commonProps = {
        width: size,
        height: size,
        style: { marginRight: "6px", marginBottom: "3px", verticalAlign: "middle" }
    };

    return <CodeSvg {...commonProps} />;

}

export default CodeIcon;