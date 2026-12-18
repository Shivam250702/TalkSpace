import React from 'react';
import styles from './Button.module.css';

const Button = ({ text, onClick, disabled = false, type = 'button' }) => (
    <button type={type} onClick={onClick} disabled={disabled} className={styles.button}>
        <span>{text}</span>
        <img className={styles.arrow} src="/images/arrow_forward.png" alt="" />
    </button>
);

export default Button;
