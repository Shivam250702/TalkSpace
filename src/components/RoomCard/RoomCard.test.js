import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import RoomCard from './RoomCard';

const speaker = (id, name) => ({ id, name, avatar: null });

test('shows topic, type, count and at most two speakers', () => {
    render(
        <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <RoomCard
                room={{
                    id: 'r1',
                    topic: 'Frontend frameworks',
                    roomType: 'social',
                    totalPeople: 7,
                    speakers: [speaker('1', 'Asha'), speaker('2', 'Ben'), speaker('3', 'Chen')],
                }}
            />
        </MemoryRouter>
    );
    expect(screen.getByText('Frontend frameworks')).toBeInTheDocument();
    expect(screen.getByText('Social')).toBeInTheDocument();
    expect(screen.getByText('7')).toBeInTheDocument();
    expect(screen.getByText('Asha')).toBeInTheDocument();
    expect(screen.queryByText('Chen')).not.toBeInTheDocument();
    expect(screen.getByText('+1 more')).toBeInTheDocument();
});
