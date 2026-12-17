import React, { useState } from 'react';
import Card from '../../../components/shared/Card/Card';
import Button from '../../../components/shared/Button/Button';
import TextInput from '../../../components/shared/TextInput/TextInput';
import { useDispatch, useSelector } from 'react-redux';
import { setName } from '../../../store/activateSlice';
import styles from './StepName.module.css';

const StepName = ({ onNext }) => {
    const  {name}  = useSelector((state) => state.activate);

    const dispatch = useDispatch();
    const [fullname, setFullname] = useState(name);
    const [error, setError] = useState('');

    function nextStep() {
        if (!fullname.trim()) {
            setError('Please enter your Name!!')
            return;
        }
        dispatch(setName(fullname.trim()));
        onNext();
    }
    return (
        <>
            <Card title="What’s your full name?" icon="goggle-emoji">
                <TextInput
                    value={fullname}
                    maxLength={50}
                    autoComplete="name"
                    onChange={(e) => setFullname(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && nextStep()}
                />
                <span className={styles.error}>{error}</span>
                <p className={styles.paragraph}>
                    People use real names at TalkSpace :) !
                </p>
                <div>
                    <Button onClick={nextStep} text="Next" />
                </div>
            </Card>
        </>
    );
};

export default StepName;