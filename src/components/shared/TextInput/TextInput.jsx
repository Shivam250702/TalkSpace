import React from 'react';
import styles from './TextInput.module.css';

const TextInput = ({ fullwidth, type = 'text', ...props }) => (
    <div>
        <input
            className={styles.input}
            style={fullwidth ? { width: '100%' } : undefined}
            type={type}
            {...props}
        />
    </div>
);

export default TextInput;
